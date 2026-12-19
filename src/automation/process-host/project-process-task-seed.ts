import type { EntityManager } from 'typeorm';
import { PROCESS_SUBJECT_TYPE_PROJECT } from '../process-subject.constants';
import { generateTaskIdentifierFromName } from './task-identifier.util';
import {
  parseStepExtensionsForTaskSeed,
  resolveTaskDueUtc,
} from './task-defaults.util';

export interface SeedProcessControlledTasksParams {
  entityManager: EntityManager;
  projectId: number;
  tenantId: number;
  processInstanceId: number;
  createdBy: number;
  statusIdByName: Record<string, number>;
  excludeStepInstanceIds?: number[];
  respectSeedTaskFlag?: boolean;
}

type InstanceStepRow = {
  step_instance_id: number;
  name: string;
  task_type: string | null;
  step_order: number;
  status: string;
  step_extensions_json: unknown;
};

const ENGINE_STATE_TO_STATUS_NAME: Record<string, string> = {
  pending: 'To Do',
  ready: 'Ready',
  in_progress: 'In Progress',
  completed: 'Done',
  blocked: 'Blocked',
  canceled: 'Done',
};

const TASK_INSERT_PLACEHOLDER =
  '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())';

export async function ensureKanbanMappings(
  em: EntityManager,
  projectId: number,
  statusIdByName: Record<string, number>,
): Promise<void> {
  for (const [engineState, statusName] of Object.entries(
    ENGINE_STATE_TO_STATUS_NAME,
  )) {
    const taskStatusId = statusIdByName[statusName];
    if (!taskStatusId) {
      throw new Error(`Missing status id for ${statusName}`);
    }
    await em.query(
      `INSERT IGNORE INTO project_step_status_mappings
         (project_id, step_instance_id, step_engine_state, task_status_id)
       VALUES (?, NULL, ?, ?)`,
      [projectId, engineState, taskStatusId],
    );
  }
}

export async function ensureDefaultProjectTaskStatuses(
  em: EntityManager,
  projectId: number,
  tenantId: number,
  createdBy: number,
): Promise<Record<string, number>> {
  const existing: Array<{ name: string; project_task_status_id: number }> =
    await em.query(
      `SELECT name, project_task_status_id
         FROM project_task_statuses
        WHERE project_id = ?`,
      [projectId],
    );

  const statusIdByName: Record<string, number> = {};
  for (const row of existing) {
    statusIdByName[row.name] = Number(row.project_task_status_id);
  }

  const defaults = [
    { name: 'To Do', statusOrder: 1, color: '#7f8c8d', blocksCompletion: 1 },
    { name: 'Ready', statusOrder: 2, color: '#2980b9', blocksCompletion: 1 },
    {
      name: 'In Progress',
      statusOrder: 3,
      color: '#8e44ad',
      blocksCompletion: 1,
    },
    { name: 'Blocked', statusOrder: 4, color: '#c0392b', blocksCompletion: 1 },
    { name: 'Done', statusOrder: 5, color: '#27ae60', blocksCompletion: 0 },
  ] as const;

  for (const s of defaults) {
    if (statusIdByName[s.name]) {
      continue;
    }
    const res: { insertId?: number } = await em.query(
      `INSERT INTO project_task_statuses
         (name, tenant_id, project_id, status_order, color, is_system, blocks_completion, created_by, updated_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        s.name,
        tenantId,
        projectId,
        s.statusOrder,
        s.color,
        1,
        s.blocksCompletion,
        createdBy,
        createdBy,
      ],
    );
    statusIdByName[s.name] = Number(res?.insertId);
  }

  return statusIdByName;
}

/**
 * Idempotent seed of process-controlled tasks from instance steps + `taskDefaults`.
 */
export async function seedProcessControlledTasks(
  params: SeedProcessControlledTasksParams,
): Promise<void> {
  const em = params.entityManager;
  const exclude = new Set(params.excludeStepInstanceIds ?? []);
  const respectSeedFlag = params.respectSeedTaskFlag !== false;

  const instanceSteps: InstanceStepRow[] = await em.query(
    `SELECT step_instance_id, name, task_type, step_order, status, step_extensions_json
       FROM process_instance_steps
      WHERE process_instance_id = ?
      ORDER BY step_order ASC`,
    [params.processInstanceId],
  );

  if (!instanceSteps.length) {
    return;
  }

  const existing: Array<{ step_instance_id: number }> = await em.query(
    `SELECT t.step_instance_id
       FROM tasks t
      WHERE t.project_id = ?
        AND t.step_instance_id IS NOT NULL`,
    [params.projectId],
  );
  const alreadySeeded = new Set(
    existing.map((r) => Number(r.step_instance_id)),
  );

  const mappingRows: Array<{
    step_engine_state: string;
    task_status_id: number;
  }> = await em.query(
    `SELECT step_engine_state, task_status_id
       FROM project_step_status_mappings
      WHERE project_id = ? AND step_instance_id IS NULL`,
    [params.projectId],
  );

  const statusIdByEngineState = new Map<string, number>();
  for (const r of mappingRows) {
    statusIdByEngineState.set(r.step_engine_state, r.task_status_id);
  }

  const assigneeByStepId = await loadPrimaryAssigneesByStepId(
    em,
    instanceSteps.map((s) => Number(s.step_instance_id)),
  );

  const placeholders: string[] = [];
  const values: unknown[] = [];

  for (const s of instanceSteps) {
    const stepId = Number(s.step_instance_id);
    if (exclude.has(stepId) || alreadySeeded.has(stepId)) {
      continue;
    }

    const { taskDefaults, seedTask } = parseStepExtensionsForTaskSeed(
      s.step_extensions_json,
    );
    if (respectSeedFlag && !seedTask) {
      continue;
    }

    const mappedStatusId =
      statusIdByEngineState.get(s.status) ?? params.statusIdByName['To Do'];
    if (!mappedStatusId) {
      throw new Error('Failed to resolve default task status id');
    }

    const name = taskDefaults.name?.trim() || s.name;
    const identifier = name
      ? generateTaskIdentifierFromName(name)
      : `task-${stepId}${params.projectId}`;

    placeholders.push(TASK_INSERT_PLACEHOLDER);
    values.push(
      params.projectId,
      params.tenantId,
      stepId,
      name,
      identifier,
      taskDefaults.description ?? null,
      taskDefaults.priority ?? 'medium',
      taskDefaults.estimatedDuration ?? 2.0,
      null,
      mappedStatusId,
      taskDefaults.statusControl ?? 'process',
      taskDefaults.effortHours ?? null,
      taskDefaults.schedulingMode ?? 'manual',
      taskDefaults.defaultShiftHours ?? 4,
      taskDefaults.primaryAssigneeId ?? assigneeByStepId.get(stepId) ?? null,
      taskDefaults.teamId ?? null,
      null,
      resolveTaskDueUtc(taskDefaults),
      params.createdBy,
      params.createdBy,
    );
  }

  if (!placeholders.length) {
    return;
  }

  await em.query(
    `INSERT INTO tasks
       (project_id, tenant_id, step_instance_id, name, task_indentifier, description, priority, estimated_duration, parent_task_id, task_status_id, status_control, effort_hours, scheduling_mode, default_shift_hours, primary_assignee_id, team_id, start_constraint_utc, finish_constraint_utc, created_by, updated_by, created_at)
     VALUES ${placeholders.join(',')}`,
    values,
  );
}

async function loadPrimaryAssigneesByStepId(
  em: EntityManager,
  stepInstanceIds: number[],
): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  if (!stepInstanceIds.length) {
    return map;
  }

  const rows: Array<{
    step_instance_id: number;
    tenant_user_id: number;
  }> = await em.query(
    `SELECT step_instance_id, tenant_user_id
       FROM process_instance_step_assignees
      WHERE step_instance_id IN (${stepInstanceIds.map(() => '?').join(',')})
      ORDER BY assignment_order ASC, instance_step_assignee_id ASC`,
    stepInstanceIds,
  );

  for (const row of rows) {
    const stepId = Number(row.step_instance_id);
    if (!map.has(stepId)) {
      map.set(stepId, Number(row.tenant_user_id));
    }
  }

  return map;
}

/**
 * After deferred project first-save: link subject, statuses/mappings, seed exec tasks.
 */
export async function materializeAfterDeferredProjectCreate(params: {
  entityManager: EntityManager;
  projectId: number;
  tenantId: number;
  processInstanceId: number;
  createdBy: number;
  excludeStepInstanceId: number;
  statusIdByName?: Record<string, number>;
}): Promise<void> {
  const em = params.entityManager;
  const projectId = params.projectId;

  await em.query(
    `UPDATE projects
        SET process_instance_id = COALESCE(process_instance_id, ?),
            updated_at = NOW()
      WHERE project_id = ?`,
    [params.processInstanceId, projectId],
  );

  await em.query(
    `UPDATE process_instances
        SET subject_type = ?,
            subject_id = ?
      WHERE process_instance_id = ?`,
    [PROCESS_SUBJECT_TYPE_PROJECT, projectId, params.processInstanceId],
  );

  const statusIdByName =
    params.statusIdByName ??
    (await ensureDefaultProjectTaskStatuses(
      em,
      projectId,
      params.tenantId,
      params.createdBy,
    ));

  await ensureKanbanMappings(em, projectId, statusIdByName);

  await seedProcessControlledTasks({
    entityManager: em,
    projectId,
    tenantId: params.tenantId,
    processInstanceId: params.processInstanceId,
    createdBy: params.createdBy,
    statusIdByName,
    excludeStepInstanceIds: [params.excludeStepInstanceId],
    respectSeedTaskFlag: true,
  });
}
