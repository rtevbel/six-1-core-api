import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResourceEntity } from '../entities/resource.entity';
import { SharedResourceEntity } from '../../sharing/entities/shared_resource.entity';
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

    const internalQb = this.resourceRepo
      .createQueryBuilder('r')
      .where('r.tenant_id = :tid', { tid: input.tenantId })
      .andWhere('r.type = :type', { type: 'human' });
    if (q) {
      internalQb.andWhere('r.name LIKE :q', { q: `%${q}%` });
    }
    const internal = await internalQb.orderBy('r.name', 'ASC').getMany();

    const now = new Date();
    const sharedRows = await this.sharedRepo
      .createQueryBuilder('sr')
      .innerJoinAndSelect('sr.resource', 'r')
      .where('sr.shared_with_tenant_id = :tid', { tid: input.tenantId })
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
}
