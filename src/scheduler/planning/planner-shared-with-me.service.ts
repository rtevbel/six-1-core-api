import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { SharedProjectEntity } from '../../sharing/entities/shared_project.entity';
import { SharedTaskEntity } from '../../sharing/entities/shared_task.entity';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { TaskEntity } from '../../projects/tasks/entities/task.entity';
import { TenantEntity } from '../../tenants/entities/tenant.entity';
import { SchedulingRequirementEntity } from '../entities/scheduling_requirement.entity';
import { PlannerSharedWithMeQueryDto } from '../dto/planner-shared-with-me.dto';
import {
  PlannerSharedTaskInboxItem,
  PlannerSharedWithMeItem,
  PlannerSharedWithMeResult,
} from '../interfaces/planner-shared-with-me.interface';
import { buildRuntimeV2ListPagination } from '../../common/runtime-v2-list-pagination';

/**
 * A2.1 partner inbox — projects/tasks shared with the partner home tenant.
 */
@Injectable()
export class PlannerSharedWithMeService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    @InjectRepository(SharedProjectEntity)
    private readonly sharedProjectRepo: Repository<SharedProjectEntity>,
    @InjectRepository(SharedTaskEntity)
    private readonly sharedTaskRepo: Repository<SharedTaskEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    @InjectRepository(TenantEntity)
    private readonly tenantRepo: Repository<TenantEntity>,
    @InjectRepository(SchedulingRequirementEntity)
    private readonly requirementRepo: Repository<SchedulingRequirementEntity>,
  ) {}

  async listSharedWithMe(
    userId: number,
    input: PlannerSharedWithMeQueryDto,
  ): Promise<PlannerSharedWithMeResult> {
    const partnerTenantId = input.tenantId;
    await this.tenantUsers.assertTenantAccess(userId, partnerTenantId);

    const page = input.page && input.page >= 1 ? input.page : 1;
    const limit = Math.min(
      input.limit && input.limit > 0 ? input.limit : 20,
      100,
    );

    const now = new Date();
    const shares = await this.sharedProjectRepo.find({
      where: {
        sharedWithTenantId: partnerTenantId,
        sharingStatus: 'active',
      },
      order: { sharingId: 'DESC' },
    });

    const activeShares = shares.filter((share) => {
      if (share.validFrom && share.validFrom > now) return false;
      if (share.validUntil && share.validUntil < now) return false;
      return true;
    });

    const total = activeShares.length;
    const start = (page - 1) * limit;
    const pageShares = activeShares.slice(start, start + limit);

    if (pageShares.length === 0) {
      return {
        items: [],
        pagination: buildRuntimeV2ListPagination(page, limit, total, 20),
      };
    }

    const projectIds = [
      ...new Set(pageShares.map((s) => Number(s.projectId)).filter((id) => id > 0)),
    ];
    const hostTenantIds = [
      ...new Set(
        pageShares.map((s) => Number(s.sharedByTenantId)).filter((id) => id > 0),
      ),
    ];

    const [projects, hosts, requirements, taskShares] = await Promise.all([
      projectIds.length
        ? this.projectRepo.find({
            where: { projectId: In(projectIds) },
            select: ['projectId', 'name'],
          })
        : Promise.resolve([] as ProjectEntity[]),
      hostTenantIds.length
        ? this.tenantRepo.find({
            where: { tenantId: In(hostTenantIds) },
            select: ['tenantId', 'name'],
          })
        : Promise.resolve([] as TenantEntity[]),
      projectIds.length
        ? this.requirementRepo.find({
            where: {
              primaryProjectId: In(projectIds),
              tenantId: In(hostTenantIds),
              status: In(['open', 'locked']),
            },
            order: { updatedAt: 'DESC' },
          })
        : Promise.resolve([] as SchedulingRequirementEntity[]),
      hostTenantIds.length
        ? this.sharedTaskRepo.find({
            where: {
              sharedWithTenantId: partnerTenantId,
              sharedByTenantId: In(hostTenantIds),
              sharingStatus: 'active',
            },
          })
        : Promise.resolve([] as SharedTaskEntity[]),
    ]);

    const projectNameById = new Map(
      projects.map((p) => [Number(p.projectId), p.name ?? null]),
    );
    const hostNameById = new Map(
      hosts.map((t) => [Number(t.tenantId), t.name ?? null]),
    );

    /** Prefer newest open/locked requirement per host+project. */
    const requirementByHostProject = new Map<string, SchedulingRequirementEntity>();
    for (const req of requirements) {
      const key = `${Number(req.tenantId)}:${Number(req.primaryProjectId)}`;
      if (!requirementByHostProject.has(key)) {
        requirementByHostProject.set(key, req);
      }
    }

    const activeTaskShares = taskShares.filter((share) => {
      if (share.validFrom && share.validFrom > now) return false;
      if (share.validUntil && share.validUntil < now) return false;
      return true;
    });

    const taskIds = [
      ...new Set(
        activeTaskShares.map((s) => Number(s.taskId)).filter((id) => id > 0),
      ),
    ];
    const tasks = taskIds.length
      ? await this.taskRepo.find({
          where: { taskId: In(taskIds) },
          select: ['taskId', 'name', 'projectId'],
        })
      : [];
    const taskById = new Map(tasks.map((t) => [Number(t.taskId), t]));

    const items: PlannerSharedWithMeItem[] = pageShares.map((share) => {
      const hostTenantId = Number(share.sharedByTenantId);
      const projectId = Number(share.projectId);
      const reqKey = `${hostTenantId}:${projectId}`;
      const requirement = requirementByHostProject.get(reqKey) ?? null;
      const scheduleScenarioId =
        requirement?.activeScenarioId ??
        requirement?.definitiveScenarioId ??
        null;

      const relatedTaskShares = activeTaskShares.filter((ts) => {
        if (Number(ts.sharedByTenantId) !== hostTenantId) return false;
        const task = taskById.get(Number(ts.taskId));
        if (!task) return true;
        return Number(task.projectId) === projectId;
      });

      const taskItems: PlannerSharedTaskInboxItem[] = relatedTaskShares.map(
        (ts) => {
          const task = taskById.get(Number(ts.taskId));
          return {
            taskId: Number(ts.taskId),
            taskName: task?.name ?? null,
            permissionLevel: ts.permissionLevel,
            sharingId: Number(ts.sharingId),
          };
        },
      );

      return {
        sharingId: Number(share.sharingId),
        hostTenantId,
        hostTenantName: hostNameById.get(hostTenantId) ?? null,
        partnerTenantId,
        projectId,
        projectName: projectNameById.get(projectId) ?? null,
        permissionLevel: share.permissionLevel,
        sharingStatus: 'active',
        validFrom: share.validFrom.toISOString(),
        validUntil: share.validUntil ? share.validUntil.toISOString() : null,
        schedulingRequirementId: requirement
          ? Number(requirement.schedulingRequirementId)
          : null,
        scheduleScenarioId:
          scheduleScenarioId != null ? Number(scheduleScenarioId) : null,
        tasks: taskItems,
      };
    });

    return {
      items,
      pagination: buildRuntimeV2ListPagination(page, limit, total, 20),
    };
  }
}
