import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { RpcException } from '@nestjs/microservices';
import { parseProcessStepExecutionConfig } from './process-step-execution.util';
import { StepOrchestratorService } from './step-orchestrator.service';
import { PROCESS_STEP_GATES_NOT_MET_MESSAGE } from '../common/constants';
import { ConfigObjectStepExecutor } from './config-object-step-executor.service';

export interface PlannerCommitCompletionParams {
  tenantId: number;
  actorUserId: number;
  projectIds: number[];
}

export interface BoundTaskCompletionParams {
  taskId: number;
  projectId: number;
  tenantId: number;
  stepInstanceId: number;
  nextStatusId: number;
  actorUserId: number;
}

/**
 * Completes process steps from configured work surfaces (planner commit, bound task Done)
 * without matching on step name, tenant, or project type.
 */
@Injectable()
export class ProcessStepWorkCompletionService {
  constructor(
    @InjectDataSource()
    private readonly dataSource: DataSource,
    private readonly orchestrator: StepOrchestratorService,
    private readonly configObjectExecutor: ConfigObjectStepExecutor,
  ) {}

  /**
   * After a planner commit, complete ready steps whose `completeOn` is `planner_commit`.
   */
  async completeReadyStepsForPlannerCommit(
    params: PlannerCommitCompletionParams,
  ): Promise<number[]> {
    const projectIds = [...new Set(params.projectIds.filter((id) => id > 0))];
    if (!projectIds.length) {
      return [];
    }

    const completedStepIds: number[] = [];

    for (const projectId of projectIds) {
      const processInstanceIds = await this.resolveProjectProcessInstanceIds(
        params.tenantId,
        projectId,
      );

      for (const processInstanceId of processInstanceIds) {
        const steps: Array<{
          step_instance_id: number;
          step_extensions_json: unknown;
        }> = await this.dataSource.query(
          `SELECT step_instance_id, step_extensions_json
             FROM process_instance_steps
            WHERE process_instance_id = ?
              AND status IN ('ready', 'in_progress')`,
          [processInstanceId],
        );

        for (const step of steps) {
          const exec = parseProcessStepExecutionConfig(step.step_extensions_json);
          if (exec.completeOn !== 'planner_commit') {
            continue;
          }

          await this.orchestrator.markCompleted(Number(step.step_instance_id), {
            cause: 'planner_commit',
            actorTenantUserId: params.actorUserId,
            failOnPrecondition: true,
            expectedProcessInstanceId: processInstanceId,
            expectedTenantId: params.tenantId,
            executionLogMetadata: { completionCause: 'planner_commit' },
          });
          completedStepIds.push(Number(step.step_instance_id));
        }
      }
    }

    return completedStepIds;
  }

  /**
   * If the bound step is configured `completeOn: bound_task_done` and the next
   * task status maps to engine `completed`, complete the step (after OD gates).
   * Returns true when the step was completed so the caller can skip a redundant
   * status write when the host adapter already synced the task.
   */
  async completeBoundStepIfTaskDone(
    params: BoundTaskCompletionParams,
  ): Promise<boolean> {
    const mapsToCompleted = await this.taskStatusMapsToCompleted(
      params.projectId,
      params.stepInstanceId,
      params.nextStatusId,
    );
    if (!mapsToCompleted) {
      return false;
    }

    const [step] = await this.dataSource.query(
      `SELECT pis.step_instance_id, pis.status, pis.step_extensions_json,
              pi.tenant_id, pi.process_instance_id
         FROM process_instance_steps pis
         INNER JOIN process_instances pi
           ON pi.process_instance_id = pis.process_instance_id
        WHERE pis.step_instance_id = ?
        LIMIT 1`,
      [params.stepInstanceId],
    );

    if (!step) {
      return false;
    }

    if (Number(step.tenant_id) !== params.tenantId) {
      throw new RpcException({
        statusCode: 403,
        message: 'Tenant scope mismatch',
      });
    }

    const exec = parseProcessStepExecutionConfig(step.step_extensions_json);
    if (exec.completeOn !== 'bound_task_done') {
      return false;
    }

    if (['completed', 'canceled', 'skipped'].includes(String(step.status))) {
      return false;
    }

    const gatesOk = await this.configObjectExecutor.areMandatoryBindingsValid(
      this.dataSource.manager,
      params.stepInstanceId,
    );
    if (!gatesOk) {
      throw new RpcException({
        statusCode: 422,
        message: PROCESS_STEP_GATES_NOT_MET_MESSAGE,
        errorCode: 'process_step_gates_not_met',
      });
    }

    await this.orchestrator.markCompleted(params.stepInstanceId, {
      cause: 'bound_task_done',
      actorTenantUserId: params.actorUserId,
      failOnPrecondition: true,
      expectedProcessInstanceId: Number(step.process_instance_id),
      expectedTenantId: params.tenantId,
      executionLogMetadata: {
        completionCause: 'bound_task_done',
        taskId: params.taskId,
      },
    });

    return true;
  }

  async resolveProjectIdsForPromote(params: {
    tenantId: number;
    primaryProjectId: number | null;
    promotedTaskIds: number[];
  }): Promise<number[]> {
    const ids = new Set<number>();
    if (params.primaryProjectId && params.primaryProjectId > 0) {
      ids.add(params.primaryProjectId);
    }

    if (params.promotedTaskIds.length) {
      const rows: Array<{ project_id: number }> = await this.dataSource.query(
        `SELECT DISTINCT project_id
           FROM tasks
          WHERE tenant_id = ?
            AND task_id IN (${params.promotedTaskIds.map(() => '?').join(',')})`,
        [params.tenantId, ...params.promotedTaskIds],
      );
      for (const row of rows) {
        ids.add(Number(row.project_id));
      }
    }

    return [...ids];
  }

  private async resolveProjectProcessInstanceIds(
    tenantId: number,
    projectId: number,
  ): Promise<number[]> {
    const ids = new Set<number>();

    const [project] = await this.dataSource.query(
      `SELECT process_instance_id
         FROM projects
        WHERE project_id = ? AND tenant_id = ?
        LIMIT 1`,
      [projectId, tenantId],
    );
    if (project?.process_instance_id) {
      ids.add(Number(project.process_instance_id));
    }

    const subjectRows: Array<{ process_instance_id: number }> =
      await this.dataSource.query(
        `SELECT process_instance_id
           FROM process_instances
          WHERE tenant_id = ?
            AND subject_type = 'project'
            AND subject_id = ?`,
        [tenantId, projectId],
      );
    for (const row of subjectRows) {
      ids.add(Number(row.process_instance_id));
    }

    return [...ids];
  }

  private async taskStatusMapsToCompleted(
    projectId: number,
    stepInstanceId: number,
    taskStatusId: number,
  ): Promise<boolean> {
    const [map] = await this.dataSource.query(
      `SELECT step_engine_state
         FROM project_step_status_mappings
        WHERE project_id = ?
          AND task_status_id = ?
          AND (step_instance_id = ? OR step_instance_id IS NULL)
        ORDER BY step_instance_id IS NULL ASC
        LIMIT 1`,
      [projectId, taskStatusId, stepInstanceId],
    );

    return map?.step_engine_state === 'completed';
  }
}
