import { Injectable } from '@nestjs/common';
import { EventsService } from '../../events/events.service';
import { PLATFORM_EVENT_NAMES } from '../../events/constants/platform-event-names.constants';
import {
  PLATFORM_SOR_OBJECT_TYPES,
  buildSorBoundDomainEventOptions,
} from '../../events/platform-domain-event.util';
import type { ProcessEngineState } from '../process-engine-state';
import { PROCESS_SUBJECT_TYPE_PROJECT } from '../process-subject.constants';
import { BaseProcessHostAdapter } from './base-process-host.adapter';
import type {
  ProcessHostContext,
  StepStateChangedContext,
} from './process-host.context';
import {
  ensureKanbanMappings,
  materializeAfterDeferredProjectCreate,
  seedProcessControlledTasks,
  type SeedProcessControlledTasksParams,
} from './project-process-task-seed';

export interface ProjectHostStartData {
  projectId: number;
  statusIdByName: Record<string, number>;
}

export type { SeedProcessControlledTasksParams };

/**
 * Tier 1 — project-bound processes: kanban mappings and process-controlled tasks.
 */
@Injectable()
export class ProjectHostAdapter extends BaseProcessHostAdapter {
  readonly subjectType = PROCESS_SUBJECT_TYPE_PROJECT;

  constructor(private readonly events: EventsService) {
    super();
  }

  async onStepStateChanged(ctx: StepStateChangedContext): Promise<void> {
    await this.syncTaskColumn(
      ctx.entityManager,
      ctx.stepInstanceId,
      ctx.engineState as ProcessEngineState,
      ctx.tenantId,
      ctx.advance?.actorTenantUserId,
      ctx.advance?.correlationId ?? ctx.correlationId ?? undefined,
    );
  }

  async canCompleteJob(ctx: ProcessHostContext): Promise<boolean> {
    const em = ctx.entityManager;
    const [agg] = await em.query(
      `SELECT
         SUM(s.status = 'completed') AS completed_count,
         COUNT(*) AS total_count
       FROM process_instance_steps s
       WHERE s.process_instance_id = ?`,
      [ctx.processInstanceId],
    );

    if (!agg || Number(agg.total_count) === 0) {
      return false;
    }

    return Number(agg.completed_count) === Number(agg.total_count);
  }

  async onProcessCompleted(ctx: ProcessHostContext): Promise<void> {
    const em = ctx.entityManager;
    const processInstanceId = ctx.processInstanceId;

    let projectId: number | null = null;

    if (ctx.subjectType === PROCESS_SUBJECT_TYPE_PROJECT && ctx.subjectId > 0) {
      projectId = ctx.subjectId;
    } else {
      const [pi] = await em.query(
        `SELECT project_id FROM projects WHERE process_instance_id = ? LIMIT 1`,
        [processInstanceId],
      );
      if (pi?.project_id) {
        projectId = Number(pi.project_id);
      }
    }

    if (!projectId) {
      const [t] = await em.query(
        `SELECT t.project_id
           FROM tasks t
           JOIN process_instance_steps s ON s.step_instance_id = t.step_instance_id
          WHERE s.process_instance_id = ?
          LIMIT 1`,
        [processInstanceId],
      );
      if (t?.project_id) {
        projectId = Number(t.project_id);
      }
    }

    if (!projectId) {
      return;
    }

    await em.query(
      `UPDATE projects
          SET status = 'completed',
              completed_at = COALESCE(completed_at, NOW()),
              updated_at = NOW()
        WHERE project_id = ? AND status <> 'completed'`,
      [projectId],
    );

    this.events.emit(
      PLATFORM_EVENT_NAMES.PROJECT_STATUS_CHANGED,
      buildSorBoundDomainEventOptions({
        objectType: PLATFORM_SOR_OBJECT_TYPES.PROJECT,
        coreId: projectId,
        tenantId: ctx.tenantId,
        actorUserId: ctx.advance?.actorTenantUserId ?? ctx.createdBy ?? 1,
        correlationId: ctx.advance?.correlationId ?? ctx.correlationId ?? undefined,
        data: { processInstanceId },
      }),
    );
  }

  async onProcessStarted(ctx: ProcessHostContext): Promise<void> {
    const hostData = ctx.hostData as ProjectHostStartData | undefined;
    if (!hostData?.projectId || !hostData?.statusIdByName) {
      throw new Error(
        'ProjectHostAdapter requires hostData.projectId and hostData.statusIdByName',
      );
    }

    await ensureKanbanMappings(
      ctx.entityManager,
      hostData.projectId,
      hostData.statusIdByName,
    );

    await seedProcessControlledTasks({
      entityManager: ctx.entityManager,
      projectId: hostData.projectId,
      tenantId: ctx.tenantId,
      processInstanceId: ctx.processInstanceId,
      createdBy: ctx.createdBy,
      statusIdByName: hostData.statusIdByName,
      respectSeedTaskFlag: true,
    });
  }

  /** @see materializeAfterDeferredProjectCreate */
  async materializeAfterDeferredProjectCreate(
    params: Parameters<typeof materializeAfterDeferredProjectCreate>[0],
  ): Promise<void> {
    return materializeAfterDeferredProjectCreate(params);
  }

  /** @see seedProcessControlledTasks */
  async seedProcessControlledTasks(
    params: SeedProcessControlledTasksParams,
  ): Promise<void> {
    return seedProcessControlledTasks(params);
  }

  private async syncTaskColumn(
    em: ProcessHostContext['entityManager'],
    stepInstanceId: number,
    engineState: ProcessEngineState,
    tenantId: number,
    actorTenantUserId?: number,
    correlationId?: string,
  ): Promise<void> {
    const [task] = await em.query(
      `SELECT t.task_id, t.project_id, t.status_control
         FROM tasks t
        WHERE t.step_instance_id = ?
        LIMIT 1`,
      [stepInstanceId],
    );
    if (!task) {
      return;
    }
    if (!['process', 'hybrid'].includes(task.status_control)) {
      return;
    }

    const [map] = await em.query(
      `SELECT m.task_status_id
         FROM project_step_status_mappings m
        WHERE m.project_id = ?
          AND m.step_engine_state = ?
          AND (m.step_instance_id = ? OR m.step_instance_id IS NULL)
        ORDER BY m.step_instance_id IS NULL ASC
        LIMIT 1`,
      [task.project_id, engineState, stepInstanceId],
    );
    if (!map?.task_status_id) {
      return;
    }

    await em.query(
      `UPDATE tasks
          SET task_status_id = ?, updated_at = NOW()
        WHERE task_id = ?`,
      [map.task_status_id, task.task_id],
    );

    this.events.emit(
      PLATFORM_EVENT_NAMES.TASK_STATUS_CHANGED,
      buildSorBoundDomainEventOptions({
        objectType: PLATFORM_SOR_OBJECT_TYPES.TASK,
        coreId: Number(task.task_id),
        tenantId,
        actorUserId: actorTenantUserId ?? 1,
        correlationId,
        data: {
          projectId: task.project_id,
          stepInstanceId,
          toStatusId: map.task_status_id,
          engineState,
        },
      }),
    );
  }
}
