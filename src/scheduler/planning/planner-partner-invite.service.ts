import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { DataSource, In, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { TenantEntity } from '../../tenants/entities/tenant.entity';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { ResourceEntity } from '../entities/resource.entity';
import { PlannerGuestEntity } from '../entities/planner_guest.entity';
import { ScheduleScenarioManageRecordEntity } from '../entities/schedule_scenario_manage_record.entity';
import { SharedProjectEntity } from '../../sharing/entities/shared_project.entity';
import { SharedResourceEntity } from '../../sharing/entities/shared_resource.entity';
import { SharedTaskEntity } from '../../sharing/entities/shared_task.entity';
import { SharingInvitationEntity } from '../../sharing/entities/sharing_invitation.entity';
import { TaskEntity } from '../../projects/tasks/entities/task.entity';
import {
  PLANNER_ASSET_SHARE_PROCESS_KEY,
  PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
} from '../seed/planner-partner-asset-process-pack.seed';
import { GLOBAL_SYSTEM_TENANT_ID } from '../../tenants/system-tenant.bootstrap';

/**
 * Work-scope modes for partner invite.
 * - share_all_project: project grant; partner sees all tasks (no shared_tasks rows).
 * - pick_tasks: project grant + shared_tasks for selected task ids.
 * - pick: deprecated people-only pick; project-wide work scope (kept for older FE/DP).
 */
export type PartnerShareMode = 'share_all_project' | 'pick_tasks' | 'pick';

type ProjectPermissionLevel = 'view' | 'edit' | 'manage';
type TaskPermissionLevel = 'view' | 'edit' | 'assign';

function mapProjectPermissionToTask(
  permission: ProjectPermissionLevel,
): TaskPermissionLevel {
  if (permission === 'view') return 'view';
  if (permission === 'manage') return 'assign';
  return 'edit';
}

/** Display badge only — not a Kind form control. */
export type PlannerPartnerSearchBadge = 'guest' | 'company';

export interface PlannerPartnerSearchItem {
  badge: PlannerPartnerSearchBadge;
  name: string;
  /** Live guest SoR id when badge=guest and committed. */
  plannerGuestId: number | null;
  /** Manage draft record key when badge=guest from scenario drafts. */
  recordKey: string | null;
  /** Onboarded SIX-1 company tenant id when badge=company. */
  partnerTenantId: number | null;
  tenantIdentifier: string | null;
  contactEmail: string | null;
  discipline: string | null;
  /** draft | sor | directory */
  source: 'draft' | 'sor' | 'directory';
  /** Company hits can start invite; guests are already partners. */
  inviteSupported: boolean;
}

/**
 * Partner company invite / asset share — orchestrates existing shared_* tables.
 * Humans: Partner collaborate. Equipment: Asset share.
 * Manage Partners search: guests + onboarded SIX-1 companies; badge only (no Kind).
 */
@Injectable()
export class PlannerPartnerInviteService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    private readonly dataSource: DataSource,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(ResourceEntity)
    private readonly resourceRepo: Repository<ResourceEntity>,
    @InjectRepository(SharedProjectEntity)
    private readonly sharedProjectRepo: Repository<SharedProjectEntity>,
    @InjectRepository(SharedResourceEntity)
    private readonly sharedResourceRepo: Repository<SharedResourceEntity>,
    @InjectRepository(SharedTaskEntity)
    private readonly sharedTaskRepo: Repository<SharedTaskEntity>,
    @InjectRepository(SharingInvitationEntity)
    private readonly invitationRepo: Repository<SharingInvitationEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    @InjectRepository(TenantEntity)
    private readonly tenantRepo: Repository<TenantEntity>,
    @InjectRepository(PlannerGuestEntity)
    private readonly guestRepo: Repository<PlannerGuestEntity>,
    @InjectRepository(ScheduleScenarioManageRecordEntity)
    private readonly manageRepo: Repository<ScheduleScenarioManageRecordEntity>,
  ) {}

  catalog() {
    return {
      partnerCollaborate: {
        processKey: PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
        objectType: 'planner_partner_collaborate',
        shareModes: ['share_all_project', 'pick_tasks'],
        /** Optional people share via resourceIds — separate from work scope. */
        humansOnly: true,
      },
      partnerSearch: {
        /** Manage → Partners Search records… */
        pattern: 'v0.1_scheduler_planner_partner_search',
        inviteProcessKey: PLANNER_PARTNER_COLLABORATE_PROCESS_KEY,
        /** No Kind dropdown — badge Guest | Company on results only. */
        badges: ['guest', 'company'],
        addPartnerIsGuestOnly: true,
      },
      assetShare: {
        processKey: PLANNER_ASSET_SHARE_PROCESS_KEY,
        objectType: 'planner_asset_share',
        nonHumanOnly: true,
      },
    };
  }

  /**
   * Unified Partners search: guest partners (live + optional Manage drafts)
   * and onboarded SIX-1 company tenants. Badge distinguishes rows — no Kind.
   */
  async searchPartners(
    userId: number,
    input: {
      tenantId: number;
      q?: string;
      schedulingRequirementId?: number;
      scheduleScenarioId?: number;
      page?: number;
      limit?: number;
    },
  ): Promise<{
    tenantId: number;
    items: PlannerPartnerSearchItem[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    try {
      await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
      const page = input.page ?? 1;
      const limit = Math.min(input.limit ?? 50, 100);
      const q = input.q?.trim();
      const like = q ? `%${q}%` : null;

      const items: PlannerPartnerSearchItem[] = [];
      const seenGuestIds = new Set<number>();

      // 1) Manage draft guest partners (scenario-scoped) when scenario provided
      if (input.scheduleScenarioId) {
        const draftQb = this.manageRepo
          .createQueryBuilder('m')
          .where('m.tenant_id = :tid', { tid: input.tenantId })
          .andWhere('m.schedule_scenario_id = :sid', {
            sid: input.scheduleScenarioId,
          })
          .andWhere('m.category = :cat', { cat: 'partner' });
        if (like) {
          draftQb.andWhere('m.name LIKE :q', { q: like });
        }
        const drafts = await draftQb
          .orderBy('m.name', 'ASC')
          .take(200)
          .getMany();
        for (const row of drafts) {
          const attrs =
            row.attrs && typeof row.attrs === 'object'
              ? (row.attrs as Record<string, unknown>)
              : {};
          const kind = String(attrs.partnerKind ?? 'guest').toLowerCase();
          if (kind === 'company') continue; // companies come from directory
          if (row.linkedMasterId != null) {
            seenGuestIds.add(Number(row.linkedMasterId));
          }
          items.push({
            badge: 'guest',
            name: row.name,
            plannerGuestId:
              row.linkedMasterId == null ? null : Number(row.linkedMasterId),
            recordKey: row.recordKey,
            partnerTenantId: null,
            tenantIdentifier: null,
            contactEmail:
              typeof attrs.contactEmail === 'string'
                ? attrs.contactEmail
                : null,
            discipline:
              typeof attrs.discipline === 'string' ? attrs.discipline : null,
            source: row.linkedMasterId != null ? 'sor' : 'draft',
            inviteSupported: false,
          });
        }
      }

      // 2) Live guest SoR (not already represented via linked draft)
      const guestQb = this.guestRepo
        .createQueryBuilder('g')
        .where('g.tenant_id = :tid', { tid: input.tenantId });
      if (like) {
        guestQb.andWhere(
          '(g.name LIKE :q OR g.contact_email LIKE :q OR g.discipline LIKE :q)',
          { q: like },
        );
      }
      const guests = await guestQb
        .orderBy('g.name', 'ASC')
        .take(200)
        .getMany();
      for (const g of guests) {
        if (seenGuestIds.has(Number(g.plannerGuestId))) continue;
        items.push({
          badge: 'guest',
          name: g.name,
          plannerGuestId: Number(g.plannerGuestId),
          recordKey: null,
          partnerTenantId: null,
          tenantIdentifier: null,
          contactEmail: g.contactEmail,
          discipline: g.discipline,
          source: 'sor',
          inviteSupported: false,
        });
      }

      // 3) Onboarded SIX-1 company directory (raw SQL — avoids relation metadata issues)
      const companyRows: Array<{
        partnerTenantId: number | string;
        name: string;
        tenantIdentifier: string;
        tenantType: string;
      }> = await this.dataSource.query(
        `
        SELECT
          t.tenant_id AS partnerTenantId,
          t.name AS name,
          t.tenant_indentifier AS tenantIdentifier,
          tt.name AS tenantType
        FROM tenants t
        INNER JOIN tenant_types tt ON tt.tenant_type_id = t.tenant_type_id
        WHERE t.tenant_id <> ?
          AND t.tenant_id <> ?
          AND LOWER(tt.name) = 'company'
          AND (? IS NULL OR t.name LIKE ? OR t.tenant_indentifier LIKE ?)
        ORDER BY t.name ASC, t.tenant_id ASC
        LIMIT 200
        `,
        [
          input.tenantId,
          GLOBAL_SYSTEM_TENANT_ID,
          like,
          like,
          like,
        ],
      );
      for (const row of companyRows) {
        items.push({
          badge: 'company',
          name: row.name,
          plannerGuestId: null,
          recordKey: null,
          partnerTenantId: Number(row.partnerTenantId),
          tenantIdentifier: row.tenantIdentifier,
          contactEmail: null,
          discipline: null,
          source: 'directory',
          inviteSupported: true,
        });
      }

      items.sort((a, b) => {
        const byName = a.name.localeCompare(b.name);
        if (byName !== 0) return byName;
        return a.badge.localeCompare(b.badge);
      });

      const total = items.length;
      const start = (page - 1) * limit;
      const pageItems = items.slice(start, start + limit);

      return {
        tenantId: input.tenantId,
        items: pageItems,
        page,
        limit,
        total,
        totalPages: total === 0 ? 0 : Math.ceil(total / limit),
      };
    } catch (err) {
      if (err instanceof RpcException) throw err;
      const message =
        err instanceof Error ? err.message : 'Partner search failed';
      throw new RpcException({
        statusCode: 500,
        message,
        errorCode: 'partner_search_failed',
      });
    }
  }

  /** @deprecated Prefer searchPartners */
  searchCompanies(
    userId: number,
    input: {
      tenantId: number;
      q?: string;
      page?: number;
      limit?: number;
      schedulingRequirementId?: number;
      scheduleScenarioId?: number;
    },
  ) {
    return this.searchPartners(userId, input);
  }

  /**
   * Invite partner company to a project.
   * Work scope: share_all_project | pick_tasks (taskIds).
   * People: optional resourceIds (or legacy shareMode=pick requiring people).
   */
  async inviteCompany(
    userId: number,
    input: {
      tenantId: number;
      partnerTenantId: number;
      projectId: number;
      shareMode: PartnerShareMode;
      taskIds?: number[];
      resourceIds?: number[];
      projectPermission?: ProjectPermissionLevel;
      resourcePermission?: 'view' | 'use' | 'manage';
      validFrom?: string;
      validUntil?: string | null;
    },
  ): Promise<{
    sharedProjectId: number;
    sharedTaskIds: number[];
    sharedResourceIds: number[];
    invitationId: number;
    invitationToken: string;
  }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    if (input.partnerTenantId === input.tenantId) {
      throw new RpcException({
        statusCode: 400,
        message: 'Cannot partner with own tenant',
        errorCode: 'partner_same_tenant',
      });
    }

    await this.assertOnboardedCompanyTenant(input.partnerTenantId);

    const project = await this.projectRepo.findOne({
      where: { projectId: input.projectId, tenantId: input.tenantId },
    });
    if (!project) {
      throw new RpcException({
        statusCode: 404,
        message: 'Project not found in tenant',
        errorCode: 'project_not_found',
      });
    }

    const validFrom = input.validFrom ? new Date(input.validFrom) : new Date();
    const validUntil = input.validUntil ? new Date(input.validUntil) : null;
    const projectPermission = input.projectPermission ?? 'edit';
    const resourcePermission = input.resourcePermission ?? 'use';
    const taskPermission = mapProjectPermissionToTask(projectPermission);

    const selectedTaskIds = await this.resolveTaskIdsForInvite(
      input.tenantId,
      input.projectId,
      input.shareMode,
      input.taskIds,
    );

    const humanIds = await this.resolveHumanIdsForInvite(
      input.tenantId,
      input.shareMode,
      input.resourceIds,
    );

    return this.dataSource.transaction(async (manager) => {
      const spRepo = manager.getRepository(SharedProjectEntity);
      const stRepo = manager.getRepository(SharedTaskEntity);
      const srRepo = manager.getRepository(SharedResourceEntity);
      const invRepo = manager.getRepository(SharingInvitationEntity);
      const taskRepo = manager.getRepository(TaskEntity);

      let sharedProject = await spRepo.findOne({
        where: {
          projectId: input.projectId,
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
        },
      });
      if (sharedProject) {
        sharedProject.permissionLevel = projectPermission;
        sharedProject.validFrom = validFrom;
        sharedProject.validUntil = validUntil ?? undefined;
        sharedProject.sharingStatus = 'pending';
        sharedProject = await spRepo.save(sharedProject);
      } else {
        sharedProject = await spRepo.save(
          spRepo.create({
            projectId: input.projectId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
            permissionLevel: projectPermission,
            validFrom,
            validUntil: validUntil ?? undefined,
            sharingStatus: 'pending',
          }),
        );
      }

      const projectTasks = await taskRepo.find({
        where: {
          projectId: input.projectId,
          tenantId: input.tenantId,
        },
        select: ['taskId'],
      });
      const projectTaskIdSet = new Set(
        projectTasks.map((t) => Number(t.taskId)).filter((id) => id > 0),
      );

      const existingTaskShares = await stRepo.find({
        where: {
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
          sharingStatus: In(['pending', 'active']),
        },
      });

      const selectedTaskIdSet = new Set(selectedTaskIds);
      const sharedTaskIds: number[] = [];

      for (const row of existingTaskShares) {
        const taskId = Number(row.taskId);
        if (!projectTaskIdSet.has(taskId)) {
          continue;
        }
        if (
          input.shareMode === 'share_all_project' ||
          input.shareMode === 'pick' ||
          !selectedTaskIdSet.has(taskId)
        ) {
          row.sharingStatus = 'revoked';
          row.revokedAt = new Date();
          await stRepo.save(row);
        }
      }

      if (input.shareMode === 'pick_tasks') {
        for (const taskId of selectedTaskIds) {
          let row = await stRepo.findOne({
            where: {
              taskId,
              sharedByTenantId: input.tenantId,
              sharedWithTenantId: input.partnerTenantId,
            },
          });
          if (row) {
            row.permissionLevel = taskPermission;
            row.validFrom = validFrom;
            row.validUntil = validUntil ?? undefined;
            row.sharingStatus = 'pending';
            row.revokedAt = undefined;
            row.revokedBy = undefined;
            row = await stRepo.save(row);
          } else {
            row = await stRepo.save(
              stRepo.create({
                taskId,
                sharedByTenantId: input.tenantId,
                sharedWithTenantId: input.partnerTenantId,
                permissionLevel: taskPermission,
                validFrom,
                validUntil: validUntil ?? undefined,
                sharingStatus: 'pending',
              }),
            );
          }
          sharedTaskIds.push(row.sharingId);
        }
      }

      const sharedResourceIds: number[] = [];
      for (const resourceId of humanIds) {
        let row = await srRepo.findOne({
          where: {
            resourceId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
          },
        });
        if (row) {
          row.permissionLevel = resourcePermission;
          row.validFrom = validFrom;
          row.validUntil = validUntil ?? undefined;
          row.sharingStatus = 'pending';
          row = await srRepo.save(row);
        } else {
          row = await srRepo.save(
            srRepo.create({
              resourceId,
              sharedByTenantId: input.tenantId,
              sharedWithTenantId: input.partnerTenantId,
              permissionLevel: resourcePermission,
              validFrom,
              validUntil: validUntil ?? undefined,
              sharingStatus: 'pending',
            }),
          );
        }
        sharedResourceIds.push(row.sharingId);
      }

      const invitationToken = randomUUID().replace(/-/g, '');
      const expiresAt =
        validUntil ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
      const invitation = await invRepo.save(
        invRepo.create({
          sharedEntityType: 'project',
          sharedEntityId: input.projectId,
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
          invitationToken,
          expiresAt,
          status: 'pending',
        }),
      );

      return {
        sharedProjectId: sharedProject.sharingId,
        sharedTaskIds,
        sharedResourceIds,
        invitationId: invitation.invitationId,
        invitationToken,
      };
    });
  }

  private async resolveTaskIdsForInvite(
    tenantId: number,
    projectId: number,
    shareMode: PartnerShareMode,
    taskIds?: number[],
  ): Promise<number[]> {
    if (shareMode !== 'pick_tasks') {
      return [];
    }
    const ids = [...new Set((taskIds ?? []).map(Number))].filter(
      (n) => Number.isFinite(n) && n > 0,
    );
    if (!ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'pick_tasks mode requires taskIds',
        errorCode: 'partner_pick_requires_tasks',
      });
    }
    const tasks = await this.taskRepo.find({
      where: {
        tenantId,
        projectId,
        taskId: In(ids),
      },
      select: ['taskId'],
    });
    if (tasks.length !== ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'One or more taskIds are not owned tasks on this project',
        errorCode: 'partner_invalid_tasks',
      });
    }
    return tasks.map((t) => Number(t.taskId));
  }

  private async resolveHumanIdsForInvite(
    tenantId: number,
    shareMode: PartnerShareMode,
    resourceIds?: number[],
  ): Promise<number[]> {
    const explicitIds = [...new Set((resourceIds ?? []).map(Number))].filter(
      (n) => Number.isFinite(n) && n > 0,
    );

    if (shareMode === 'pick') {
      if (!explicitIds.length) {
        throw new RpcException({
          statusCode: 400,
          message: 'pick mode requires resourceIds (human resources)',
          errorCode: 'partner_pick_requires_resources',
        });
      }
    }

    if (explicitIds.length) {
      const humans = await this.resourceRepo.find({
        where: {
          tenantId,
          type: 'human',
          resourceId: In(explicitIds),
        },
      });
      if (humans.length !== explicitIds.length) {
        throw new RpcException({
          statusCode: 400,
          message: 'One or more resourceIds are not owned human resources',
          errorCode: 'partner_invalid_resources',
        });
      }
      return humans.map((h) => h.resourceId);
    }

    // share_all_project with no people list: share all owned humans (legacy).
    if (shareMode === 'share_all_project') {
      const humans = await this.resourceRepo.find({
        where: { tenantId, type: 'human' },
        take: 500,
      });
      return humans.map((h) => h.resourceId);
    }

    return [];
  }

  /**
   * Ensure partnerTenantId is an onboarded company tenant (not system / missing).
   */
  async assertOnboardedCompanyTenant(partnerTenantId: number): Promise<void> {
    if (
      !Number.isFinite(partnerTenantId) ||
      partnerTenantId <= 0 ||
      partnerTenantId === GLOBAL_SYSTEM_TENANT_ID
    ) {
      throw new RpcException({
        statusCode: 400,
        message: 'Invalid partner company tenant',
        errorCode: 'partner_company_invalid',
      });
    }
    const rows: Array<{ tenant_id: number }> = await this.dataSource.query(
      `
      SELECT t.tenant_id
      FROM tenants t
      INNER JOIN tenant_types tt ON tt.tenant_type_id = t.tenant_type_id
      WHERE t.tenant_id = ?
        AND LOWER(tt.name) = 'company'
      LIMIT 1
      `,
      [partnerTenantId],
    );
    if (!rows.length) {
      throw new RpcException({
        statusCode: 404,
        message: 'Partner company tenant not found',
        errorCode: 'partner_company_not_found',
      });
    }
  }

  /**
   * Share equipment (non-human) with another tenant.
   */
  async shareAssets(
    userId: number,
    input: {
      tenantId: number;
      partnerTenantId: number;
      resourceIds: number[];
      permissionLevel?: 'view' | 'use' | 'manage';
      validFrom?: string;
      validUntil?: string | null;
    },
  ): Promise<{ sharedResourceIds: number[]; invitationId: number }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    await this.assertOnboardedCompanyTenant(input.partnerTenantId);
    const ids = [...new Set((input.resourceIds ?? []).map(Number))].filter(
      (n) => Number.isFinite(n) && n > 0,
    );
    if (!ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'resourceIds required for asset share',
        errorCode: 'asset_share_requires_resources',
      });
    }

    const equipment = await this.resourceRepo.find({
      where: {
        tenantId: input.tenantId,
        type: 'equipment',
        resourceId: In(ids),
      },
    });
    if (equipment.length !== ids.length) {
      throw new RpcException({
        statusCode: 400,
        message: 'Only owned equipment resources can be asset-shared',
        errorCode: 'asset_share_humans_forbidden',
      });
    }

    const validFrom = input.validFrom ? new Date(input.validFrom) : new Date();
    const validUntil = input.validUntil ? new Date(input.validUntil) : null;
    const permissionLevel = input.permissionLevel ?? 'use';

    return this.dataSource.transaction(async (manager) => {
      const srRepo = manager.getRepository(SharedResourceEntity);
      const invRepo = manager.getRepository(SharingInvitationEntity);
      const sharedResourceIds: number[] = [];

      for (const resourceId of ids) {
        let row = await srRepo.findOne({
          where: {
            resourceId,
            sharedByTenantId: input.tenantId,
            sharedWithTenantId: input.partnerTenantId,
          },
        });
        if (row) {
          row.permissionLevel = permissionLevel;
          row.validFrom = validFrom;
          row.validUntil = validUntil ?? undefined;
          row.sharingStatus = 'pending';
          row = await srRepo.save(row);
        } else {
          row = await srRepo.save(
            srRepo.create({
              resourceId,
              sharedByTenantId: input.tenantId,
              sharedWithTenantId: input.partnerTenantId,
              permissionLevel,
              validFrom,
              validUntil: validUntil ?? undefined,
              sharingStatus: 'pending',
            }),
          );
        }
        sharedResourceIds.push(row.sharingId);
      }

      const invitation = await invRepo.save(
        invRepo.create({
          sharedEntityType: 'resource',
          sharedEntityId: ids[0],
          sharedByTenantId: input.tenantId,
          sharedWithTenantId: input.partnerTenantId,
          invitationToken: randomUUID().replace(/-/g, ''),
          expiresAt:
            validUntil ?? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
          status: 'pending',
        }),
      );

      return {
        sharedResourceIds,
        invitationId: invitation.invitationId,
      };
    });
  }
}
