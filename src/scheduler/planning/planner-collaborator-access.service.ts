import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { In, Repository } from 'typeorm';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { TenantUsersEntity } from '../../tenants/tenant_users/entities/tenant_user.entity';
import { AuthorizationService } from '../../authorization/authorization.service';
import { SharedProjectEntity } from '../../sharing/entities/shared_project.entity';
import { SharedTaskEntity } from '../../sharing/entities/shared_task.entity';
import { ScheduleScenarioEntity } from '../entities/schedule_scenario.entity';
import { SchedulingRequirementEntity } from '../entities/scheduling_requirement.entity';
import { ScenarioPlannedTaskEntity } from '../entities/scenario_planned_task.entity';
import {
  PlannerCollaboratorContext,
  PlannerCollaboratorKind,
} from '../interfaces/planner-human-collab.interface';

export type PlannerCollabNeed =
  | 'read'
  | 'comment'
  | 'edit'
  | 'lock'
  | 'lock_override';

const NEED_PERMISSION: Record<PlannerCollabNeed, string> = {
  read: 'scheduler.read',
  comment: 'scheduler.collab.comment',
  edit: 'scheduler.collab.lock',
  lock: 'scheduler.collab.lock',
  lock_override: 'scheduler.collab.lock_override',
};

/** Minimum shared_projects.permission_level required for each need. */
const NEED_SHARE_LEVEL: Record<
  PlannerCollabNeed,
  Array<'view' | 'edit' | 'manage'>
> = {
  read: ['view', 'edit', 'manage'],
  comment: ['edit', 'manage'],
  edit: ['edit', 'manage'],
  lock: ['edit', 'manage'],
  lock_override: [], // partners never
};

/**
 * Admission for Planner human collab.
 * Host members via assertTenantAccess; company partners via grant ∩ permission (A2).
 */
@Injectable()
export class PlannerCollaboratorAccessService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    private readonly authorization: AuthorizationService,
    @InjectRepository(ScheduleScenarioEntity)
    private readonly scenarioRepo: Repository<ScheduleScenarioEntity>,
    @InjectRepository(SchedulingRequirementEntity)
    private readonly requirementRepo: Repository<SchedulingRequirementEntity>,
    @InjectRepository(SharedProjectEntity)
    private readonly sharedProjectRepo: Repository<SharedProjectEntity>,
    @InjectRepository(SharedTaskEntity)
    private readonly sharedTaskRepo: Repository<SharedTaskEntity>,
    @InjectRepository(TenantUsersEntity)
    private readonly tenantUserRepo: Repository<TenantUsersEntity>,
    @InjectRepository(ScenarioPlannedTaskEntity)
    private readonly plannedTaskRepo: Repository<ScenarioPlannedTaskEntity>,
  ) {}

  async assertAccess(
    userId: number,
    hostTenantId: number,
    scenarioId: number,
    opts?: { plannedTaskId?: number; need?: PlannerCollabNeed },
  ): Promise<PlannerCollaboratorContext> {
    const need: PlannerCollabNeed = opts?.need ?? 'read';
    const plannedTaskId = opts?.plannedTaskId;

    const scenario = await this.scenarioRepo.findOne({
      where: { scheduleScenarioId: scenarioId, tenantId: hostTenantId },
    });
    if (!scenario) {
      throw new RpcException({
        statusCode: 404,
        message: 'Scenario not found',
        errorCode: 'scenario_not_found',
      });
    }

    try {
      await this.tenantUsers.assertTenantAccess(userId, hostTenantId);
      return {
        userId,
        hostTenantId,
        homeTenantId: hostTenantId,
        scenarioId,
        collaboratorKind: 'host' satisfies PlannerCollaboratorKind,
      };
    } catch {
      // Fall through to company-partner grant path (A2).
    }

    if (need === 'lock_override') {
      throw new RpcException({
        statusCode: 403,
        message: 'Partners cannot override item locks',
        errorCode: 'collaborator_forbidden',
      });
    }

    return this.assertPartnerAccess(
      userId,
      hostTenantId,
      scenarioId,
      scenario.schedulingRequirementId,
      need,
      plannedTaskId,
    );
  }

  /**
   * Host membership or partner project grant for a scheduling requirement
   * (A2.1 board/requirement reads when no scenario is active yet).
   */
  async assertRequirementAccess(
    userId: number,
    hostTenantId: number,
    schedulingRequirementId: number,
    opts?: { need?: PlannerCollabNeed },
  ): Promise<PlannerCollaboratorContext> {
    const need: PlannerCollabNeed = opts?.need ?? 'read';

    try {
      await this.tenantUsers.assertTenantAccess(userId, hostTenantId);
      return {
        userId,
        hostTenantId,
        homeTenantId: hostTenantId,
        scenarioId: 0,
        collaboratorKind: 'host' satisfies PlannerCollaboratorKind,
      };
    } catch {
      // Partner path.
    }

    if (need === 'lock_override') {
      throw new RpcException({
        statusCode: 403,
        message: 'Partners cannot override item locks',
        errorCode: 'collaborator_forbidden',
      });
    }

    return this.assertPartnerAccess(
      userId,
      hostTenantId,
      0,
      schedulingRequirementId,
      need,
      undefined,
    );
  }

  /**
   * When active shared_tasks exist for host→partner, return granted task ids
   * (pick-scope). When none exist, return null (project share covers all tasks).
   */
  async listGrantedTaskIdsOrNull(
    hostTenantId: number,
    partnerTenantId: number,
  ): Promise<number[] | null> {
    const taskShares = await this.sharedTaskRepo.find({
      where: {
        sharedByTenantId: hostTenantId,
        sharedWithTenantId: partnerTenantId,
        sharingStatus: 'active',
      },
    });
    const now = new Date();
    const active = taskShares.filter((share) => {
      if (share.validFrom && share.validFrom > now) return false;
      if (share.validUntil && share.validUntil < now) return false;
      return true;
    });
    if (active.length === 0) {
      return null;
    }
    return active
      .map((row) => Number(row.taskId))
      .filter((id) => Number.isFinite(id) && id > 0);
  }

  private async assertPartnerAccess(
    userId: number,
    hostTenantId: number,
    scenarioId: number,
    schedulingRequirementId: number,
    need: PlannerCollabNeed,
    plannedTaskId?: number,
  ): Promise<PlannerCollaboratorContext> {
    const requirement = await this.requirementRepo.findOne({
      where: {
        schedulingRequirementId,
        tenantId: hostTenantId,
      },
    });
    const projectId = requirement?.primaryProjectId ?? null;
    if (projectId == null || projectId <= 0) {
      throw new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      });
    }

    const memberships = await this.tenantUserRepo.find({
      where: { userId },
      select: ['tenantUserId', 'tenantId', 'userId'],
    });
    if (memberships.length === 0) {
      throw new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      });
    }

    const partnerTenantIds = memberships
      .map((m) => Number(m.tenantId))
      .filter((id) => Number.isFinite(id) && id > 0 && id !== hostTenantId);

    if (partnerTenantIds.length === 0) {
      throw new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      });
    }

    const now = new Date();
    const shares = await this.sharedProjectRepo.find({
      where: {
        projectId,
        sharedByTenantId: hostTenantId,
        sharedWithTenantId: In(partnerTenantIds),
        sharingStatus: 'active',
      },
    });

    const activeShares = shares.filter((share) => {
      if (share.validFrom && share.validFrom > now) return false;
      if (share.validUntil && share.validUntil < now) return false;
      return true;
    });

    if (activeShares.length === 0) {
      throw new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      });
    }

    const allowedLevels = NEED_SHARE_LEVEL[need];
    const shareForNeed = activeShares.find((s) =>
      allowedLevels.includes(s.permissionLevel),
    );
    if (!shareForNeed) {
      throw new RpcException({
        statusCode: 403,
        message: 'Partner grant does not cover this action',
        errorCode: 'partner_scope_exceeded',
      });
    }

    const homeTenantId = Number(shareForNeed.sharedWithTenantId);
    const partnerMembership = memberships.find(
      (m) => Number(m.tenantId) === homeTenantId,
    );
    if (!partnerMembership) {
      throw new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      });
    }

    const partnerTenantUserId = Number(partnerMembership.tenantUserId);
    const requiredPerm = NEED_PERMISSION[need];
    const allowed = await this.authorization.hasPermissions(
      userId,
      [requiredPerm],
      partnerTenantUserId,
    );
    if (!allowed) {
      throw new RpcException({
        statusCode: 403,
        message: 'Partner role lacks required Planner permission',
        errorCode: 'collaborator_forbidden',
      });
    }

    if (
      scenarioId > 0 &&
      plannedTaskId != null &&
      plannedTaskId > 0
    ) {
      await this.assertPlannedTaskInPartnerScope(
        hostTenantId,
        homeTenantId,
        scenarioId,
        plannedTaskId,
      );
    }

    return {
      userId,
      hostTenantId,
      homeTenantId,
      scenarioId,
      collaboratorKind: 'partner' satisfies PlannerCollaboratorKind,
    };
  }

  /**
   * When active shared_tasks exist between host and partner, planned items must
   * map to a granted task. If no task shares exist, project share is enough.
   */
  private async assertPlannedTaskInPartnerScope(
    hostTenantId: number,
    partnerTenantId: number,
    scenarioId: number,
    plannedTaskId: number,
  ): Promise<void> {
    const taskShares = await this.sharedTaskRepo.find({
      where: {
        sharedByTenantId: hostTenantId,
        sharedWithTenantId: partnerTenantId,
        sharingStatus: 'active',
      },
    });
    if (taskShares.length === 0) {
      return;
    }

    const planned = await this.plannedTaskRepo.findOne({
      where: {
        scenarioPlannedTaskId: plannedTaskId,
        scheduleScenarioId: scenarioId,
      },
    });
    if (!planned) {
      throw new RpcException({
        statusCode: 404,
        message: 'Planned task not found',
        errorCode: 'planned_task_not_found',
      });
    }

    const grantedTaskIds = new Set(
      taskShares.map((row) => Number(row.taskId)).filter((id) => id > 0),
    );
    if (!grantedTaskIds.has(Number(planned.taskId))) {
      throw new RpcException({
        statusCode: 403,
        message: 'Partner grant does not cover this task',
        errorCode: 'partner_scope_exceeded',
      });
    }
  }
}
