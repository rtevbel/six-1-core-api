import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { randomUUID } from 'crypto';
import { ScheduleScenarioManageRecordEntity } from '../entities/schedule_scenario_manage_record.entity';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { ResourceEntity } from '../entities/resource.entity';
import { ResourceMetaEntity } from '../entities/resource_meta.entity';
import { TenantTeamEntity } from '../../tenants/tenant_teams/entities/tenant_team.entity';
import { PlannerGuestEntity } from '../entities/planner_guest.entity';
import { ConfigObjectEntity } from '../../config_objects/entities/config_object.entity';
import { ConfigCustomObjectInstanceEntity } from '../../config_objects/entities/config_custom_object_instance.entity';
import { ManageRecordCategory } from '../constants';
import { PLANNER_MANAGE_TEMPLATE_SET_KEY } from '../seed/planner-manage-process-pack.seed';
import { resolveTenantUserActorId } from '../../common/utils/resolve-tenant-user-actor.util';

export type ManagePublishCategoryResult = {
  category: ManageRecordCategory;
  created: number;
  updated: number;
  skipped: number;
  recordKeys: string[];
};

export type ManagePublishResult = {
  committedCount: number;
  recordKeys: string[];
  byCategory: ManagePublishCategoryResult[];
};

/**
 * Week — Commit publishers: Option A drafts → live targets (idempotent via linkedMasterId).
 * Never clones partner-granted remote resources.
 */
@Injectable()
export class PlannerManagePublishService {
  constructor(
    @InjectRepository(ScheduleScenarioManageRecordEntity)
    private readonly manageRepo: Repository<ScheduleScenarioManageRecordEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
    @InjectRepository(ResourceEntity)
    private readonly resourceRepo: Repository<ResourceEntity>,
    @InjectRepository(ResourceMetaEntity)
    private readonly resourceMetaRepo: Repository<ResourceMetaEntity>,
    @InjectRepository(TenantTeamEntity)
    private readonly teamRepo: Repository<TenantTeamEntity>,
    @InjectRepository(PlannerGuestEntity)
    private readonly guestRepo: Repository<PlannerGuestEntity>,
    @InjectRepository(ConfigObjectEntity)
    private readonly configObjectRepo: Repository<ConfigObjectEntity>,
    @InjectRepository(ConfigCustomObjectInstanceEntity)
    private readonly customInstanceRepo: Repository<ConfigCustomObjectInstanceEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async publishForPromote(
    scheduleScenarioId: number,
    tenantId: number,
    revision: number,
    actorUserId: number,
    committedAt: Date = new Date(),
  ): Promise<ManagePublishResult> {
    const rows = await this.manageRepo.find({
      where: { scheduleScenarioId, tenantId },
      order: { name: 'ASC', scheduleScenarioManageRecordId: 'ASC' },
    });

    const byCategoryMap = new Map<ManageRecordCategory, ManagePublishCategoryResult>();
    const ensureCat = (c: ManageRecordCategory): ManagePublishCategoryResult => {
      let r = byCategoryMap.get(c);
      if (!r) {
        r = { category: c, created: 0, updated: 0, skipped: 0, recordKeys: [] };
        byCategoryMap.set(c, r);
      }
      return r;
    };

    const iso = committedAt.toISOString();
    const allKeys: string[] = [];

    await this.dataSource.transaction(async (manager) => {
      const manageRepo = manager.getRepository(ScheduleScenarioManageRecordEntity);
      const projectRepo = manager.getRepository(ProjectEntity);
      const resourceRepo = manager.getRepository(ResourceEntity);
      const resourceMetaRepo = manager.getRepository(ResourceMetaEntity);
      const teamRepo = manager.getRepository(TenantTeamEntity);
      const guestRepo = manager.getRepository(PlannerGuestEntity);
      const customInstanceRepo = manager.getRepository(
        ConfigCustomObjectInstanceEntity,
      );
      const configObjectRepo = manager.getRepository(ConfigObjectEntity);
      // JWT actor is often users.user_id; material instances FK tenant_users.
      const actorTenantUserId = await resolveTenantUserActorId(
        manager,
        tenantId,
        actorUserId,
      );

      // Parent projects first
      const ordered = [...rows].sort((a, b) => {
        if (a.category !== 'project' && b.category === 'project') return 1;
        if (a.category === 'project' && b.category !== 'project') return -1;
        if (a.category === 'project' && b.category === 'project') {
          const ap = a.parentRecordKey ? 1 : 0;
          const bp = b.parentRecordKey ? 1 : 0;
          return ap - bp;
        }
        return 0;
      });

      const keyToMaster = new Map<string, number>();

      for (const row of ordered) {
        const cat = ensureCat(row.category);
        cat.recordKeys.push(row.recordKey);
        allKeys.push(row.recordKey);

        const attrs =
          row.attrs && typeof row.attrs === 'object' ? { ...row.attrs } : {};

        // Already linked shared/remote person — do not clone
        if (
          (row.category === 'person' || row.category === 'equipment') &&
          attrs.linkSharedOnly === true &&
          row.linkedMasterId != null
        ) {
          cat.skipped += 1;
          attrs.committedAt = iso;
          attrs.committedRevision = revision;
          row.attrs = attrs;
          await manageRepo.save(row);
          continue;
        }

        let masterId = row.linkedMasterId;
        let created = false;

        switch (row.category) {
          case 'project': {
            const result = await this.publishProject(
              projectRepo,
              ordered,
              keyToMaster,
              row,
              tenantId,
              actorUserId,
            );
            masterId = result.masterId;
            created = result.created;
            keyToMaster.set(row.recordKey, masterId);
            break;
          }
          case 'person': {
            const result = await this.publishResource(
              resourceRepo,
              resourceMetaRepo,
              row,
              tenantId,
              'human',
            );
            masterId = result.masterId;
            created = result.created;
            break;
          }
          case 'equipment': {
            const result = await this.publishResource(
              resourceRepo,
              resourceMetaRepo,
              row,
              tenantId,
              'equipment',
            );
            masterId = result.masterId;
            created = result.created;
            break;
          }
          case 'team': {
            const result = await this.publishTeam(
              teamRepo,
              row,
              tenantId,
              actorUserId,
            );
            masterId = result.masterId;
            created = result.created;
            break;
          }
          case 'material': {
            const result = await this.publishMaterial(
              configObjectRepo,
              customInstanceRepo,
              row,
              tenantId,
              actorTenantUserId,
            );
            masterId = result.masterId;
            created = result.created;
            break;
          }
          case 'partner': {
            const kind = String(attrs.partnerKind ?? 'guest');
            if (kind === 'company') {
              // Company partners: tenant link only — no SoR invent
              cat.skipped += 1;
              attrs.committedAt = iso;
              attrs.committedRevision = revision;
              row.attrs = attrs;
              await manageRepo.save(row);
              continue;
            }
            const result = await this.publishGuest(
              guestRepo,
              row,
              tenantId,
              actorUserId,
            );
            masterId = result.masterId;
            created = result.created;
            break;
          }
          default:
            cat.skipped += 1;
            continue;
        }

        if (created) cat.created += 1;
        else cat.updated += 1;

        row.linkedMasterId = masterId;
        attrs.committedAt = iso;
        attrs.committedRevision = revision;
        row.attrs = attrs;
        await manageRepo.save(row);
      }
    });

    return {
      committedCount: allKeys.length,
      recordKeys: allKeys,
      byCategory: Array.from(byCategoryMap.values()),
    };
  }

  private async publishProject(
    projectRepo: Repository<ProjectEntity>,
    allRows: ScheduleScenarioManageRecordEntity[],
    keyToMaster: Map<string, number>,
    row: ScheduleScenarioManageRecordEntity,
    tenantId: number,
    actorUserId: number,
  ): Promise<{ masterId: number; created: boolean }> {
    const attrs = (row.attrs ?? {}) as Record<string, unknown>;
    let parentProjectId = 0;
    if (row.parentRecordKey) {
      parentProjectId =
        keyToMaster.get(row.parentRecordKey) ??
        allRows.find(
          (r) =>
            r.recordKey === row.parentRecordKey && r.linkedMasterId != null,
        )?.linkedMasterId ??
        0;
    }

    if (row.linkedMasterId != null) {
      const existing = await projectRepo.findOne({
        where: { projectId: row.linkedMasterId, tenantId },
      });
      if (existing) {
        existing.name = row.name;
        if (typeof attrs.notes === 'string') {
          existing.description = attrs.notes;
        }
        existing.parentProjectId = parentProjectId;
        await projectRepo.save(existing);
        return { masterId: existing.projectId, created: false };
      }
    }

    const code =
      typeof attrs.code === 'string' && attrs.code.trim()
        ? attrs.code.trim()
        : `PM-${row.recordKey.slice(0, 8)}`;
    const entity = projectRepo.create({
      name: row.name,
      description:
        typeof attrs.notes === 'string' ? attrs.notes : undefined,
      projectIdentifier: `${code}-${tenantId}-${randomUUID().slice(0, 8)}`,
      parentProjectId,
      tenantId,
      createdBy: actorUserId,
      updatedBy: actorUserId,
    } as Partial<ProjectEntity>);
    const saved = await projectRepo.save(entity as ProjectEntity);
    return { masterId: saved.projectId, created: true };
  }

  private async publishResource(
    resourceRepo: Repository<ResourceEntity>,
    resourceMetaRepo: Repository<ResourceMetaEntity>,
    row: ScheduleScenarioManageRecordEntity,
    tenantId: number,
    type: 'human' | 'equipment',
  ): Promise<{ masterId: number; created: boolean }> {
    const attrs = (row.attrs ?? {}) as Record<string, unknown>;
    const tenantUserId =
      type === 'human' && typeof attrs.tenantUserId === 'number'
        ? attrs.tenantUserId
        : undefined;

    if (row.linkedMasterId != null) {
      const existing = await resourceRepo.findOne({
        where: { resourceId: row.linkedMasterId, tenantId },
      });
      if (existing) {
        existing.name = row.name;
        if (typeof attrs.notes === 'string') {
          existing.description = attrs.notes;
        }
        await resourceRepo.save(existing);
        await this.upsertResourceMeta(resourceMetaRepo, existing.resourceId, attrs);
        return { masterId: existing.resourceId, created: false };
      }
    }

    const entity = resourceRepo.create({
      name: row.name,
      description: typeof attrs.notes === 'string' ? attrs.notes : undefined,
      type,
      tenantId,
      tenantUserId: tenantUserId ?? null,
      isShared: 0,
    } as Partial<ResourceEntity>);
    const saved = await resourceRepo.save(entity as ResourceEntity);
    await this.upsertResourceMeta(resourceMetaRepo, saved.resourceId, attrs);
    return { masterId: saved.resourceId, created: true };
  }

  private async upsertResourceMeta(
    resourceMetaRepo: Repository<ResourceMetaEntity>,
    resourceId: number,
    attrs: Record<string, unknown>,
  ): Promise<void> {
    const meta: Record<string, unknown> = {};
    for (const key of [
      'hoursPerDay',
      'region',
      'skills',
      'email',
      'phone',
      'absent',
      'status',
      'projectRecordKey',
    ]) {
      if (attrs[key] !== undefined) meta[key] = attrs[key];
    }
    if (!Object.keys(meta).length) return;

    let row = await resourceMetaRepo.findOne({ where: { resourceId } });
    if (row) {
      row.metaJson = { ...(row.metaJson ?? {}), ...meta };
      await resourceMetaRepo.save(row);
      return;
    }
    await resourceMetaRepo.save(
      resourceMetaRepo.create({
        resourceId,
        metaJson: meta,
      }),
    );
  }

  private async publishTeam(
    teamRepo: Repository<TenantTeamEntity>,
    row: ScheduleScenarioManageRecordEntity,
    tenantId: number,
    actorUserId: number,
  ): Promise<{ masterId: number; created: boolean }> {
    const attrs = (row.attrs ?? {}) as Record<string, unknown>;
    if (row.linkedMasterId != null) {
      const existing = await teamRepo.findOne({
        where: { tenantTeamId: row.linkedMasterId, tenantId },
      });
      if (existing) {
        existing.name = row.name;
        if (typeof attrs.notes === 'string') {
          existing.description = attrs.notes;
        }
        await teamRepo.save(existing);
        return { masterId: existing.tenantTeamId, created: false };
      }
    }

    const entity = teamRepo.create({
      tenantId,
      name: row.name,
      teamIdentifier: `team-${tenantId}-${randomUUID().slice(0, 8)}`,
      description: typeof attrs.notes === 'string' ? attrs.notes : '',
      createdBy: actorUserId,
    } as Partial<TenantTeamEntity>);
    const saved = await teamRepo.save(entity as TenantTeamEntity);
    return { masterId: saved.tenantTeamId, created: true };
  }

  private async publishGuest(
    guestRepo: Repository<PlannerGuestEntity>,
    row: ScheduleScenarioManageRecordEntity,
    tenantId: number,
    actorUserId: number,
  ): Promise<{ masterId: number; created: boolean }> {
    const attrs = (row.attrs ?? {}) as Record<string, unknown>;
    const statusRaw = String(attrs.status ?? 'ready');
    const status =
      statusRaw === 'committed' || statusRaw === 'at_risk' ? statusRaw : 'ready';

    if (row.linkedMasterId != null) {
      const existing = await guestRepo.findOne({
        where: { plannerGuestId: row.linkedMasterId, tenantId },
      });
      if (existing) {
        existing.name = row.name;
        existing.contactEmail =
          typeof attrs.contactEmail === 'string' ? attrs.contactEmail : null;
        existing.discipline =
          typeof attrs.discipline === 'string' ? attrs.discipline : null;
        existing.status = status;
        existing.metaJson = attrs;
        existing.updatedBy = actorUserId;
        await guestRepo.save(existing);
        return { masterId: existing.plannerGuestId, created: false };
      }
    }

    const saved = await guestRepo.save(
      guestRepo.create({
        tenantId,
        name: row.name,
        contactEmail:
          typeof attrs.contactEmail === 'string' ? attrs.contactEmail : null,
        discipline:
          typeof attrs.discipline === 'string' ? attrs.discipline : null,
        status,
        metaJson: attrs,
        createdBy: actorUserId,
        updatedBy: actorUserId,
      }),
    );
    return { masterId: saved.plannerGuestId, created: true };
  }

  private async publishMaterial(
    configObjectRepo: Repository<ConfigObjectEntity>,
    customInstanceRepo: Repository<ConfigCustomObjectInstanceEntity>,
    row: ScheduleScenarioManageRecordEntity,
    tenantId: number,
    actorUserId: number,
  ): Promise<{ masterId: number; created: boolean }> {
    const attrs = (row.attrs ?? {}) as Record<string, unknown>;
    const payload = { name: row.name, ...attrs };

    if (row.linkedMasterId != null) {
      const existing = await customInstanceRepo.findOne({
        where: {
          configCustomObjectInstanceId: row.linkedMasterId,
          tenantId,
        },
      });
      if (existing) {
        existing.payload = payload;
        existing.status = 'PUBLISHED';
        existing.updatedBy = actorUserId;
        await customInstanceRepo.save(existing);
        return {
          masterId: existing.configCustomObjectInstanceId,
          created: false,
        };
      }
    }

    const configObject = await configObjectRepo
      .createQueryBuilder('co')
      .innerJoin(
        'config_template_sets',
        'cts',
        'cts.config_template_set_id = co.config_template_set_id',
      )
      .where('cts.key = :key', { key: PLANNER_MANAGE_TEMPLATE_SET_KEY })
      .andWhere('co.object_type = :ot', { ot: 'planner_manage_material' })
      .getOne();

    if (!configObject) {
      // Pack missing — skip inventing; caller still stamps via linked null path
      throw new Error(
        'planner_manage_material config object missing; run Manage process pack seed',
      );
    }

    const saved = await customInstanceRepo.save(
      customInstanceRepo.create({
        tenantId,
        configObjectId: configObject.configObjectId,
        payload,
        status: 'PUBLISHED',
        createdBy: actorUserId,
        updatedBy: actorUserId,
      }),
    );
    return {
      masterId: saved.configCustomObjectInstanceId,
      created: true,
    };
  }
}
