import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { Repository } from 'typeorm';
import { PlannerGuestEntity } from '../entities/planner_guest.entity';
import {
  PlannerGuestGrantEntity,
  PlannerGuestGrantPermission,
  PlannerGuestGrantStatus,
} from '../entities/planner_guest_grant.entity';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { NO_RECORD_FOUND_MESSAGE } from '../../common/constants';

export interface PlannerGuestGrantView {
  plannerGuestGrantId: number;
  plannerGuestId: number;
  projectId: number | null;
  taskId: number | null;
  permissionLevel: PlannerGuestGrantPermission;
  validFrom: string;
  validUntil: string | null;
  grantStatus: PlannerGuestGrantStatus;
}

@Injectable()
export class PlannerGuestService {
  constructor(
    @InjectRepository(PlannerGuestEntity)
    private readonly guestRepo: Repository<PlannerGuestEntity>,
    @InjectRepository(PlannerGuestGrantEntity)
    private readonly grantRepo: Repository<PlannerGuestGrantEntity>,
    private readonly tenantUsers: TenantUsersService,
  ) {}

  async listGuests(
    userId: number,
    tenantId: number,
  ): Promise<
    Array<{
      plannerGuestId: number;
      name: string;
      contactEmail: string | null;
      discipline: string | null;
      status: string;
    }>
  > {
    await this.tenantUsers.assertTenantAccess(userId, tenantId);
    const rows = await this.guestRepo.find({
      where: { tenantId },
      order: { name: 'ASC' },
      take: 200,
    });
    return rows.map((g) => ({
      plannerGuestId: g.plannerGuestId,
      name: g.name,
      contactEmail: g.contactEmail,
      discipline: g.discipline,
      status: g.status,
    }));
  }

  async upsertGrant(
    userId: number,
    input: {
      tenantId: number;
      plannerGuestId: number;
      projectId?: number | null;
      taskId?: number | null;
      permissionLevel: PlannerGuestGrantPermission;
      validFrom?: string;
      validUntil?: string | null;
      grantStatus?: PlannerGuestGrantStatus;
      plannerGuestGrantId?: number;
    },
  ): Promise<PlannerGuestGrantView> {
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

    if (!input.projectId && !input.taskId) {
      throw new RpcException({
        statusCode: 400,
        message: 'Guest grant requires projectId and/or taskId',
        errorCode: 'guest_grant_scope_required',
      });
    }

    let row: PlannerGuestGrantEntity | null = null;
    if (input.plannerGuestGrantId != null) {
      row = await this.grantRepo.findOne({
        where: {
          plannerGuestGrantId: input.plannerGuestGrantId,
          tenantId: input.tenantId,
        },
      });
    }

    if (!row) {
      row = this.grantRepo.create({
        tenantId: input.tenantId,
        plannerGuestId: input.plannerGuestId,
        createdBy: userId,
      });
    }

    row.projectId = input.projectId ?? null;
    row.taskId = input.taskId ?? null;
    row.permissionLevel = input.permissionLevel;
    row.validFrom = input.validFrom
      ? new Date(input.validFrom)
      : row.validFrom ?? new Date();
    row.validUntil =
      input.validUntil === undefined
        ? (row.validUntil ?? null)
        : input.validUntil
          ? new Date(input.validUntil)
          : null;
    row.grantStatus = input.grantStatus ?? row.grantStatus ?? 'active';
    row.updatedBy = userId;

    const saved = await this.grantRepo.save(row);
    return this.toGrantView(saved);
  }

  async listGrants(
    userId: number,
    input: {
      tenantId: number;
      plannerGuestId?: number;
      projectId?: number;
    },
  ): Promise<{ items: PlannerGuestGrantView[] }> {
    await this.tenantUsers.assertTenantAccess(userId, input.tenantId);
    const where: Record<string, unknown> = { tenantId: input.tenantId };
    if (input.plannerGuestId != null) where.plannerGuestId = input.plannerGuestId;
    if (input.projectId != null) where.projectId = input.projectId;

    const rows = await this.grantRepo.find({
      where,
      order: { plannerGuestGrantId: 'DESC' },
      take: 200,
    });
    return { items: rows.map((r) => this.toGrantView(r)) };
  }

  private toGrantView(row: PlannerGuestGrantEntity): PlannerGuestGrantView {
    return {
      plannerGuestGrantId: row.plannerGuestGrantId,
      plannerGuestId: row.plannerGuestId,
      projectId: row.projectId,
      taskId: row.taskId,
      permissionLevel: row.permissionLevel,
      validFrom: row.validFrom.toISOString(),
      validUntil: row.validUntil ? row.validUntil.toISOString() : null,
      grantStatus: row.grantStatus,
    };
  }
}
