import { Inject, Injectable, forwardRef } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { Repository } from 'typeorm';
import { AuthorizationService } from './authorization.service';
import { TenantUsersService } from '../tenants/tenant_users/tenant_users.service';
import { TaskEntity } from '../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProcessInstanceStepObjectInstanceEntity } from '../process_instances/process_instance_steps/process_instance_step_object_instances/entities/process_instance_step_object_instance.entity';
import { ProcessInstanceStepAssigneeEntity } from '../process_instances/process_instance_steps/entities/process_instance_step_assignee.entity';

export interface TaskListAccessScope {
  tenantId: number | null;
  tenantUserId: number | null;
  restrictToAssignee: boolean;
}

/**
 * Tenant + assignment checks for task execution and bound work forms.
 * Members without task-manage or planner access only see/update assigned work.
 */
@Injectable()
export class AssignedWorkAccessService {
  constructor(
    @Inject(forwardRef(() => TenantUsersService))
    private readonly tenantUsersService: TenantUsersService,
    private readonly authorizationService: AuthorizationService,
    @InjectRepository(TaskEntity)
    private readonly taskRepository: Repository<TaskEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepository: Repository<ProjectEntity>,
    @InjectRepository(ProcessInstanceStepObjectInstanceEntity)
    private readonly stepObjectInstanceRepository: Repository<ProcessInstanceStepObjectInstanceEntity>,
    @InjectRepository(ProcessInstanceStepAssigneeEntity)
    private readonly stepAssigneeRepository: Repository<ProcessInstanceStepAssigneeEntity>,
  ) {}

  async resolveTaskListAccess(
    userId: number,
    filters: { tenantId?: number; projectId?: number },
  ): Promise<TaskListAccessScope> {
    const tenantId = await this.resolveTenantId(filters);
    if (tenantId == null) {
      return { tenantId: null, tenantUserId: null, restrictToAssignee: false };
    }

    const membership = await this.tenantUsersService.assertTenantAccess(
      userId,
      tenantId,
    );
    if (membership.isSuperAdmin) {
      return {
        tenantId,
        tenantUserId: membership.tenantUserId,
        restrictToAssignee: false,
      };
    }

    const canViewAll = await this.canViewAllTenantTasks(
      userId,
      membership.tenantUserId ?? undefined,
    );
    return {
      tenantId,
      tenantUserId: membership.tenantUserId,
      restrictToAssignee: !canViewAll,
    };
  }

  async assertCanAccessTask(
    userId: number,
    task: Pick<TaskEntity, 'tenantId' | 'primaryAssigneeId'>,
  ): Promise<void> {
    const membership = await this.tenantUsersService.assertTenantAccess(
      userId,
      task.tenantId,
    );
    if (membership.isSuperAdmin) {
      return;
    }

    const canViewAll = await this.canViewAllTenantTasks(
      userId,
      membership.tenantUserId ?? undefined,
    );
    if (canViewAll) {
      return;
    }

    if (
      membership.tenantUserId == null ||
      task.primaryAssigneeId == null ||
      Number(task.primaryAssigneeId) !== Number(membership.tenantUserId)
    ) {
      throw new RpcException({
        statusCode: 403,
        message: 'Task is not assigned to you',
      });
    }
  }

  async assertCanUpdateCustomObjectInstance(
    userId: number,
    tenantId: number,
    configCustomObjectInstanceId: number,
  ): Promise<void> {
    if (!Number.isInteger(tenantId) || tenantId < 1) {
      const canManageSystem = await this.authorizationService.hasPermissions(
        userId,
        ['config.manage'],
      );
      if (!canManageSystem) {
        throw new RpcException({
          statusCode: 403,
          message: 'Insufficient permissions',
        });
      }
      return;
    }

    const membership = await this.tenantUsersService.assertTenantAccess(
      userId,
      tenantId,
    );
    if (membership.isSuperAdmin) {
      return;
    }

    const tenantUserId = membership.tenantUserId ?? undefined;
    if (
      await this.authorizationService.hasPermissions(
        userId,
        ['config.manage'],
        tenantUserId,
      )
    ) {
      return;
    }

    if (
      !(await this.authorizationService.hasPermissions(
        userId,
        ['tasks.update'],
        tenantUserId,
      ))
    ) {
      throw new RpcException({
        statusCode: 403,
        message: 'Insufficient permissions',
      });
    }

    const assigned = await this.isAssignedToBoundWork(
      tenantId,
      membership.tenantUserId,
      configCustomObjectInstanceId,
    );
    if (!assigned) {
      throw new RpcException({
        statusCode: 403,
        message: 'Task is not assigned to you',
      });
    }
  }

  private async canViewAllTenantTasks(
    userId: number,
    tenantUserId?: number,
  ): Promise<boolean> {
    return this.authorizationService.hasAnyPermissions(
      userId,
      ['tasks.manage', 'scheduler.read'],
      tenantUserId,
    );
  }

  private async resolveTenantId(filters: {
    tenantId?: number;
    projectId?: number;
  }): Promise<number | null> {
    if (typeof filters.tenantId === 'number' && filters.tenantId > 0) {
      return filters.tenantId;
    }
    if (typeof filters.projectId === 'number' && filters.projectId > 0) {
      const project = await this.projectRepository.findOne({
        where: { projectId: filters.projectId },
        select: ['projectId', 'tenantId'],
      });
      return project?.tenantId ?? null;
    }
    return null;
  }

  private async isAssignedToBoundWork(
    tenantId: number,
    tenantUserId: number | null,
    configCustomObjectInstanceId: number,
  ): Promise<boolean> {
    if (tenantUserId == null) {
      return false;
    }

    const binding = await this.stepObjectInstanceRepository.findOne({
      where: { configCustomObjectInstanceId },
      select: ['stepObjectInstanceId', 'stepInstanceId'],
    });
    if (!binding?.stepInstanceId) {
      return false;
    }

    const assignee = await this.stepAssigneeRepository.findOne({
      where: {
        stepInstanceId: binding.stepInstanceId,
        tenantUserId,
      },
      select: ['instanceStepAssigneeId'],
    });
    if (assignee) {
      return true;
    }

    const task = await this.taskRepository.findOne({
      where: {
        tenantId,
        stepInstanceId: binding.stepInstanceId,
        primaryAssigneeId: tenantUserId,
      },
      select: ['taskId'],
    });
    return Boolean(task);
  }
}
