import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import type { FindOptionsSelect } from 'typeorm';
import { Repository } from 'typeorm';
import { ProcessInstanceEntity } from '../../process_instances/entities/process_instance.entity';
import { ProcessInstanceStepEntity } from '../../process_instances/process_instance_steps/entities/process_instance_step.entity';

/**
 * Lightweight loader for notification process/workflow context (NV3).
 */
@Injectable()
export class NotificationProcessContextLoader {
  constructor(
    @InjectRepository(ProcessInstanceEntity)
    private readonly processRepository: Repository<ProcessInstanceEntity>,
    @InjectRepository(ProcessInstanceStepEntity)
    private readonly stepRepository: Repository<ProcessInstanceStepEntity>,
  ) {}

  async loadProcessInstance(
    processInstanceId: number,
  ): Promise<ProcessInstanceEntity | null> {
    return this.processRepository.findOne({
      where: { processInstanceId },
      select: {
        processInstanceId: true,
        processTemplateId: true,
        status: true,
        subjectType: true,
        subjectId: true,
        // TypeORM's `FindOptionsSelect` is picky for JSON columns under strict TS.
        context: true as unknown as FindOptionsSelect<ProcessInstanceEntity>['context'],
      } as FindOptionsSelect<ProcessInstanceEntity>,
    });
  }

  async loadStepInstance(
    stepInstanceId: number,
  ): Promise<ProcessInstanceStepEntity | null> {
    return this.stepRepository.findOne({
      where: { stepInstanceId },
      select: {
        stepInstanceId: true,
        processInstanceId: true,
        name: true,
        stepOrder: true,
        status: true,
        stepExtensionsJson:
          true as unknown as FindOptionsSelect<ProcessInstanceStepEntity>['stepExtensionsJson'],
      } as FindOptionsSelect<ProcessInstanceStepEntity>,
    });
  }

  async loadBoundTask(stepInstanceId: number): Promise<{
    taskId: number;
    projectId: number;
    dueAt: Date | null;
    primaryAssigneeId: number | null;
  } | null> {
    const rows: Array<{
      task_id: number;
      project_id: number;
      finish_constraint_utc: Date | string | null;
      primary_assignee_id: number | null;
    }> = await this.stepRepository.manager.query(
      `SELECT task_id, project_id, finish_constraint_utc, primary_assignee_id
         FROM tasks
        WHERE step_instance_id = ?
        LIMIT 1`,
      [stepInstanceId],
    );
    const row = rows[0];
    if (!row) {
      return null;
    }
    return {
      taskId: Number(row.task_id),
      projectId: Number(row.project_id),
      dueAt: row.finish_constraint_utc
        ? new Date(row.finish_constraint_utc)
        : null,
      primaryAssigneeId: row.primary_assignee_id
        ? Number(row.primary_assignee_id)
        : null,
    };
  }
}
