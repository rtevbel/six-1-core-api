import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { In, Repository } from 'typeorm';
import { randomBytes } from 'crypto';
import { PlannerGuestEntity } from '../entities/planner_guest.entity';
import { PlannerGuestGrantEntity } from '../entities/planner_guest_grant.entity';
import { TaskEntity } from '../../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { NO_RECORD_FOUND_MESSAGE } from '../../common/constants';

/**
 * Guest Portal Core foundations — invite token + assigned project/task scope.
 * Full portal UI / auth product is Gateway+FE; this is the durable Core API.
 */
@Injectable()
export class PlannerGuestPortalService {
  constructor(
    @InjectRepository(PlannerGuestEntity)
    private readonly guestRepo: Repository<PlannerGuestEntity>,
    @InjectRepository(PlannerGuestGrantEntity)
    private readonly grantRepo: Repository<PlannerGuestGrantEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    private readonly tenantUsers: TenantUsersService,
  ) {}

  /**
   * Issue / refresh Guest Portal invite token for a guest (Planner host).
   */
  async createInvite(
    userId: number,
    input: {
      tenantId: number;
      plannerGuestId: number;
      expiresInDays?: number;
    },
  ): Promise<{
    plannerGuestId: number;
    inviteToken: string;
    inviteExpiresAt: string;
    portalPathHint: string;
  }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    const guest = await this.guestRepo.findOne({
      where: {
        plannerGuestId: input.plannerGuestId,
        tenantId: input.tenantId,
      },
    });
    if (!guest) {
      throw new RpcException(
        NO_RECORD_FOUND_MESSAGE.replaceAll(
          '{entity_name}',
          PlannerGuestEntity.name,
        ),
      );
    }

    const days = Math.min(Math.max(input.expiresInDays ?? 14, 1), 90);
    const token = randomBytes(24).toString('hex');
    const expires = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    guest.inviteToken = token;
    guest.inviteExpiresAt = expires;
    guest.updatedBy = userId;
    await this.guestRepo.save(guest);

    return {
      plannerGuestId: guest.plannerGuestId,
      inviteToken: token,
      inviteExpiresAt: expires.toISOString(),
      portalPathHint: `/guest-portal?token=${token}`,
    };
  }

  /**
   * Resolve invite token → guest session context (no host JWT).
   */
  async resolveSession(input: { inviteToken: string }): Promise<{
    plannerGuestId: number;
    tenantId: number;
    name: string;
    contactEmail: string | null;
    inviteExpiresAt: string;
  }> {
    const token = input.inviteToken?.trim();
    if (!token) {
      throw new RpcException({
        statusCode: 401,
        message: 'Invalid guest invite',
        errorCode: 'guest_invite_invalid',
      });
    }
    const guest = await this.guestRepo.findOne({
      where: { inviteToken: token },
    });
    if (!guest?.inviteExpiresAt || guest.inviteExpiresAt.getTime() < Date.now()) {
      throw new RpcException({
        statusCode: 401,
        message: 'Guest invite expired or invalid',
        errorCode: 'guest_invite_expired',
      });
    }
    return {
      plannerGuestId: guest.plannerGuestId,
      tenantId: guest.tenantId,
      name: guest.name,
      contactEmail: guest.contactEmail,
      inviteExpiresAt: guest.inviteExpiresAt.toISOString(),
    };
  }

  /**
   * Tasks/projects in active guest grants (assigned activities only).
   */
  async listAssigned(
    input: { inviteToken: string },
  ): Promise<{
    guest: { plannerGuestId: number; name: string };
    projects: Array<{ projectId: number; name: string; permissionLevel: string }>;
    tasks: Array<{
      taskId: number;
      projectId: number;
      name: string;
      permissionLevel: string;
    }>;
  }> {
    const session = await this.resolveSession(input);
    const now = new Date();
    const grants = await this.grantRepo.find({
      where: {
        tenantId: session.tenantId,
        plannerGuestId: session.plannerGuestId,
        grantStatus: 'active',
      },
      take: 500,
    });

    const active = grants.filter((g) => {
      if (g.validFrom && g.validFrom > now) return false;
      if (g.validUntil && g.validUntil < now) return false;
      return true;
    });

    const projectIds = [
      ...new Set(
        active.map((g) => g.projectId).filter((id): id is number => id != null),
      ),
    ];
    const taskIds = [
      ...new Set(
        active.map((g) => g.taskId).filter((id): id is number => id != null),
      ),
    ];

    const projects =
      projectIds.length === 0
        ? []
        : await this.projectRepo.find({
            where: { projectId: In(projectIds), tenantId: session.tenantId },
          });

    let tasks: TaskEntity[] = [];
    if (taskIds.length) {
      tasks = await this.taskRepo.find({
        where: { taskId: In(taskIds) },
        take: 500,
      });
      tasks = tasks.filter((t) => Number(t.tenantId) === session.tenantId);
    } else if (projectIds.length) {
      // Project-level grant without task ids → all tasks on those projects
      tasks = await this.taskRepo.find({
        where: { projectId: In(projectIds) },
        take: 500,
      });
      tasks = tasks.filter((t) => Number(t.tenantId) === session.tenantId);
    }

    const permByProject = new Map<number, string>();
    const permByTask = new Map<number, string>();
    for (const g of active) {
      if (g.projectId != null) {
        permByProject.set(g.projectId, g.permissionLevel);
      }
      if (g.taskId != null) {
        permByTask.set(g.taskId, g.permissionLevel);
      }
    }

    return {
      guest: {
        plannerGuestId: session.plannerGuestId,
        name: session.name,
      },
      projects: projects.map((p) => ({
        projectId: p.projectId,
        name: p.name,
        permissionLevel: permByProject.get(p.projectId) ?? 'view',
      })),
      tasks: tasks.map((t) => ({
        taskId: t.taskId,
        projectId: Number(t.projectId),
        name: t.name,
        permissionLevel:
          permByTask.get(t.taskId) ??
          permByProject.get(Number(t.projectId)) ??
          'view',
      })),
    };
  }

  /**
   * Limited guest update: rename / description only when grant allows edit+.
   */
  async updateAssignedTask(input: {
    inviteToken: string;
    taskId: number;
    name?: string;
    description?: string;
  }): Promise<{ taskId: number; name: string; description: string | null }> {
    const assigned = await this.listAssigned({ inviteToken: input.inviteToken });
    const hit = assigned.tasks.find((t) => t.taskId === input.taskId);
    if (!hit) {
      throw new RpcException({
        statusCode: 403,
        message: 'Task not in guest grant scope',
        errorCode: 'guest_task_forbidden',
      });
    }
    if (hit.permissionLevel === 'view') {
      throw new RpcException({
        statusCode: 403,
        message: 'Guest grant is view-only',
        errorCode: 'guest_task_readonly',
      });
    }

    const task = await this.taskRepo.findOne({
      where: { taskId: input.taskId },
    });
    if (!task) {
      throw new RpcException({
        statusCode: 404,
        message: 'Task not found',
        errorCode: 'task_not_found',
      });
    }
    if (input.name?.trim()) task.name = input.name.trim().slice(0, 255);
    if (input.description !== undefined) {
      task.description = input.description?.slice(0, 5000) ?? undefined;
    }
    const saved = await this.taskRepo.save(task);
    return {
      taskId: saved.taskId,
      name: saved.name,
      description: saved.description ?? null,
    };
  }
}
