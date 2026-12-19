import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResourceEntity } from '../entities/resource.entity';
import { SharedResourceEntity } from '../../sharing/entities/shared_resource.entity';
import { TenantTeamEntity } from '../../tenants/tenant_teams/entities/tenant_team.entity';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';

export type PlannerPersonOrigin = 'internal' | 'partner';

export interface PlannerPersonListItem {
  resourceId: number;
  name: string;
  origin: PlannerPersonOrigin;
  ownerTenantId: number;
  sharingId: number | null;
  validUntil: string | null;
  tenantUserId: number | null;
}

export interface PlannerAssigneeCatalogPerson {
  tenantUserId: number;
  resourceId: number;
  name: string;
}

export interface PlannerAssigneeCatalogTeam {
  tenantTeamId: number;
  name: string;
}

export interface PlannerAssigneeCatalog {
  people: PlannerAssigneeCatalogPerson[];
  teams: PlannerAssigneeCatalogTeam[];
}

export interface PlannerAssigneeLookupItem {
  assigneeKey: number | string;
  label: string;
  subjectType: 'user' | 'team';
  subjectId: number;
  tenantUserId: number | null;
  tenantTeamId: number | null;
  resourceId: number | null;
}

/**
 * Planner People list: own humans + actively shared-in humans (Partner grants via shared_resources).
 * Never clones remote rows.
 */
@Injectable()
export class PlannerPeopleService {
  constructor(
    @InjectRepository(ResourceEntity)
    private readonly resourceRepo: Repository<ResourceEntity>,
    @InjectRepository(SharedResourceEntity)
    private readonly sharedRepo: Repository<SharedResourceEntity>,
    @InjectRepository(TenantTeamEntity)
    private readonly teamRepo: Repository<TenantTeamEntity>,
    private readonly tenantUsers: TenantUsersService,
  ) {}

  async listPeople(
    userId: number,
    input: { tenantId: number; q?: string; page?: number; limit?: number },
  ): Promise<{
    tenantId: number;
    items: PlannerPersonListItem[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    const page = input.page ?? 1;
    const limit = Math.min(input.limit ?? 50, 100);
    const q = input.q?.trim();

    const items = await this.collectPeople(input.tenantId, q);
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
  }

  /**
   * Full people/team catalog for planner assignment. Caller must already
   * have asserted tenant or collaborator access.
   */
  async listAssigneeCatalog(tenantId: number): Promise<PlannerAssigneeCatalog> {
    const people = (await this.collectPeople(tenantId))
      .filter(
        (person): person is PlannerPersonListItem & { tenantUserId: number } =>
          person.tenantUserId != null && person.tenantUserId > 0,
      )
      .map((person) => ({
        tenantUserId: person.tenantUserId,
        resourceId: person.resourceId,
        name: person.name,
      }));

    const teams = (
      await this.teamRepo.find({
        where: { tenantId },
        order: { name: 'ASC' },
      })
    ).map((team) => ({
      tenantTeamId: Number(team.tenantTeamId),
      name: team.name,
    }));

    return { people, teams };
  }

  /**
   * OD lookup rows for `planner.assignees`. People use numeric tenantUserId
   * keys; teams use `team:{tenantTeamId}`.
   */
  async listAssignees(
    userId: number,
    input: {
      tenantId: number;
      q?: string;
      search?: string;
      page?: number;
      limit?: number;
    },
  ): Promise<{
    tenantId: number;
    items: PlannerAssigneeLookupItem[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    const page = input.page ?? 1;
    const limit = Math.min(input.limit ?? 50, 200);
    const query = (input.q ?? input.search)?.trim().toLowerCase();
    const catalog = await this.listAssigneeCatalog(input.tenantId);

    const items: PlannerAssigneeLookupItem[] = [
      ...catalog.people.map((person) => ({
        assigneeKey: person.tenantUserId,
        label: person.name,
        subjectType: 'user' as const,
        subjectId: person.tenantUserId,
        tenantUserId: person.tenantUserId,
        tenantTeamId: null,
        resourceId: person.resourceId,
      })),
      ...catalog.teams.map((team) => ({
        assigneeKey: `team:${team.tenantTeamId}`,
        label: team.name,
        subjectType: 'team' as const,
        subjectId: team.tenantTeamId,
        tenantUserId: null,
        tenantTeamId: team.tenantTeamId,
        resourceId: null,
      })),
    ].filter((item) =>
      query ? item.label.toLowerCase().includes(query) : true,
    );

    items.sort((a, b) => a.label.localeCompare(b.label));
    const total = items.length;
    const start = (page - 1) * limit;

    return {
      tenantId: input.tenantId,
      items: items.slice(start, start + limit),
      page,
      limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / limit),
    };
  }

  async findHumanResourceIdForTenantUser(
    tenantId: number,
    tenantUserId: number,
  ): Promise<number | null> {
    const internal = await this.resourceRepo.findOne({
      where: { tenantId, tenantUserId, type: 'human' },
    });
    if (internal?.resourceId) {
      return Number(internal.resourceId);
    }

    const now = new Date();
    const shared = await this.sharedRepo
      .createQueryBuilder('sr')
      .innerJoinAndSelect('sr.resource', 'r')
      .where('sr.shared_with_tenant_id = :tid', { tid: tenantId })
      .andWhere('sr.sharing_status = :st', { st: 'active' })
      .andWhere('sr.valid_from <= :now', { now })
      .andWhere('(sr.valid_until IS NULL OR sr.valid_until >= :now)', { now })
      .andWhere('r.type = :type', { type: 'human' })
      .andWhere('r.tenant_user_id = :tenantUserId', { tenantUserId })
      .getOne();

    return shared?.resource?.resourceId
      ? Number(shared.resource.resourceId)
      : null;
  }

  async findTenantUserIdForHumanResource(
    tenantId: number,
    resourceId: number,
  ): Promise<number | null> {
    const resource = await this.resourceRepo.findOne({
      where: { resourceId, type: 'human' },
    });
    if (!resource?.tenantUserId) {
      return null;
    }
    if (Number(resource.tenantId) === tenantId) {
      return Number(resource.tenantUserId);
    }

    const now = new Date();
    const shared = await this.sharedRepo
      .createQueryBuilder('sr')
      .where('sr.shared_with_tenant_id = :tid', { tid: tenantId })
      .andWhere('sr.resource_id = :resourceId', { resourceId })
      .andWhere('sr.sharing_status = :st', { st: 'active' })
      .andWhere('sr.valid_from <= :now', { now })
      .andWhere('(sr.valid_until IS NULL OR sr.valid_until >= :now)', { now })
      .getOne();

    return shared ? Number(resource.tenantUserId) : null;
  }

  private async collectPeople(
    tenantId: number,
    q?: string,
  ): Promise<PlannerPersonListItem[]> {
    const internalQb = this.resourceRepo
      .createQueryBuilder('r')
      .where('r.tenant_id = :tid', { tid: tenantId })
      .andWhere('r.type = :type', { type: 'human' });
    if (q) {
      internalQb.andWhere('r.name LIKE :q', { q: `%${q}%` });
    }
    const internal = await internalQb.orderBy('r.name', 'ASC').getMany();

    const now = new Date();
    const sharedRows = await this.sharedRepo
      .createQueryBuilder('sr')
      .innerJoinAndSelect('sr.resource', 'r')
      .where('sr.shared_with_tenant_id = :tid', { tid: tenantId })
      .andWhere('sr.sharing_status = :st', { st: 'active' })
      .andWhere('sr.valid_from <= :now', { now })
      .andWhere('(sr.valid_until IS NULL OR sr.valid_until >= :now)', { now })
      .andWhere('r.type = :type', { type: 'human' })
      .getMany();

    const items: PlannerPersonListItem[] = [];

    for (const r of internal) {
      items.push({
        resourceId: r.resourceId,
        name: r.name,
        origin: 'internal',
        ownerTenantId: r.tenantId,
        sharingId: null,
        validUntil: null,
        tenantUserId: r.tenantUserId ?? null,
      });
    }

    const seen = new Set(items.map((i) => i.resourceId));
    for (const sr of sharedRows) {
      const r = sr.resource;
      if (!r || seen.has(r.resourceId)) continue;
      if (q && !r.name.toLowerCase().includes(q.toLowerCase())) continue;
      seen.add(r.resourceId);
      items.push({
        resourceId: r.resourceId,
        name: r.name,
        origin: 'partner',
        ownerTenantId: sr.sharedByTenantId,
        sharingId: sr.sharingId,
        validUntil: sr.validUntil ? sr.validUntil.toISOString() : null,
        tenantUserId: r.tenantUserId ?? null,
      });
    }

    items.sort((a, b) => a.name.localeCompare(b.name));
    return items;
  }
}
