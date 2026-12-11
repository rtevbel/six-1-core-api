import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RpcException } from '@nestjs/microservices';
import { LessThan, Repository } from 'typeorm';
import { SCHEDULER_DOMAIN_EVENT_COLLAB_LOCK } from '../constants';
import {
  PlannerCollabLockAcquireDto,
  PlannerCollabLockHeartbeatDto,
  PlannerCollabLockListDto,
  PlannerCollabLockReleaseDto,
} from '../dto/planner-human-collab.dto';
import { PlannerItemLockEntity } from '../entities/planner_item_lock.entity';
import { ScheduleScenarioEntity } from '../entities/schedule_scenario.entity';
import {
  PlannerLockListView,
  PlannerLockReleaseView,
  PlannerLockView,
} from '../interfaces/planner-human-collab.interface';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';

const DEFAULT_LOCK_TTL_SEC = 120;

@Injectable()
export class PlannerItemLockService {
  constructor(
    private readonly config: ConfigService,
    private readonly access: PlannerCollaboratorAccessService,
    private readonly events: EventEmitter2,
    @InjectRepository(PlannerItemLockEntity)
    private readonly lockRepo: Repository<PlannerItemLockEntity>,
    @InjectRepository(ScheduleScenarioEntity)
    private readonly scenarioRepo: Repository<ScheduleScenarioEntity>,
  ) {}

  async acquire(
    userId: number,
    dto: PlannerCollabLockAcquireDto,
  ): Promise<PlannerLockView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { plannedTaskId: dto.plannedTaskId, need: 'lock' },
    );

    if (dto.override && ctx.collaboratorKind === 'partner') {
      throw new RpcException({
        statusCode: 403,
        message: 'Partners cannot override item locks',
        errorCode: 'collaborator_forbidden',
      });
    }

    const now = new Date();
    await this.lockRepo.delete({
      scheduleScenarioId: dto.scenarioId,
      plannedTaskId: dto.plannedTaskId,
      expiresAt: LessThan(now),
    });

    let existing = await this.lockRepo.findOne({
      where: {
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: dto.plannedTaskId,
      },
    });

    if (existing && existing.expiresAt.getTime() > now.getTime()) {
      if (existing.holderUserId === userId) {
        existing.expiresAt = this.expiresAt(now);
        existing.clientId = dto.clientId;
        existing = await this.lockRepo.save(existing);
        return this.toView(existing);
      }
      if (!dto.override) {
        throw new RpcException({
          statusCode: 409,
          message: 'Item is locked by another user',
          errorCode: 'lock_held',
          holderUserId: existing.holderUserId,
          expiresAt: existing.expiresAt.toISOString(),
        });
      }
      // override path — permission enforced by controller RequirePermissions
      existing.holderUserId = userId;
      existing.holderHomeTenantId = ctx.homeTenantId;
      existing.clientId = dto.clientId;
      existing.acquiredAt = now;
      existing.expiresAt = this.expiresAt(now);
      existing = await this.lockRepo.save(existing);
      this.emitLock(existing, 'transfer', userId);
      return this.toView(existing);
    }

    const scenario = await this.scenarioRepo.findOne({
      where: {
        scheduleScenarioId: dto.scenarioId,
        tenantId: dto.tenantId,
      },
    });

    const row =
      existing ??
      this.lockRepo.create({
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: dto.plannedTaskId,
      });
    row.holderUserId = userId;
    row.holderHomeTenantId = ctx.homeTenantId;
    row.mode = 'exclusive';
    row.clientId = dto.clientId;
    row.revisionAtAcquire = scenario?.revision ?? null;
    row.acquiredAt = now;
    row.expiresAt = this.expiresAt(now);
    const saved = await this.lockRepo.save(row);
    this.emitLock(saved, existing ? 'acquire' : 'acquire', userId);
    return this.toView(saved);
  }

  async release(
    userId: number,
    dto: PlannerCollabLockReleaseDto,
  ): Promise<PlannerLockReleaseView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      plannedTaskId: dto.plannedTaskId,
      need: 'lock',
    });

    const existing = await this.lockRepo.findOne({
      where: {
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: dto.plannedTaskId,
      },
    });
    if (!existing || existing.expiresAt.getTime() <= Date.now()) {
      throw new RpcException({
        statusCode: 404,
        message: 'Lock not found',
        errorCode: 'lock_not_found',
      });
    }
    if (existing.holderUserId !== userId) {
      throw new RpcException({
        statusCode: 403,
        message: 'Only the lock holder can release',
        errorCode: 'collaborator_forbidden',
      });
    }
    await this.lockRepo.remove(existing);
    this.emitLock(existing, 'release', userId);
    return { released: true };
  }

  async heartbeat(
    userId: number,
    dto: PlannerCollabLockHeartbeatDto,
  ): Promise<PlannerLockView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      plannedTaskId: dto.plannedTaskId,
      need: 'lock',
    });

    const existing = await this.lockRepo.findOne({
      where: {
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: dto.plannedTaskId,
      },
    });
    if (
      !existing ||
      existing.expiresAt.getTime() <= Date.now() ||
      existing.holderUserId !== userId
    ) {
      throw new RpcException({
        statusCode: 404,
        message: 'Lock not found',
        errorCode: 'lock_not_found',
      });
    }
    existing.clientId = dto.clientId;
    existing.expiresAt = this.expiresAt(new Date());
    const saved = await this.lockRepo.save(existing);
    this.emitLock(saved, 'heartbeat', userId);
    return this.toView(saved);
  }

  async list(
    userId: number,
    dto: PlannerCollabLockListDto,
  ): Promise<PlannerLockListView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      need: 'read',
    });
    const now = new Date();
    const rows = await this.lockRepo.find({
      where: {
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
      },
    });
    return {
      locks: rows
        .filter((r) => r.expiresAt.getTime() > now.getTime())
        .map((r) => this.toView(r)),
    };
  }

  /**
   * Transfer an active lease to another collaborator (Mode B approve).
   * Caller must already have authorized the transfer.
   */
  async transferTo(
    tenantId: number,
    scenarioId: number,
    plannedTaskId: number,
    toUserId: number,
    toHomeTenantId: number,
    clientId: string,
    actorId: number,
  ): Promise<PlannerLockView> {
    const now = new Date();
    await this.lockRepo.delete({
      scheduleScenarioId: scenarioId,
      plannedTaskId,
      expiresAt: LessThan(now),
    });

    let existing = await this.lockRepo.findOne({
      where: { scheduleScenarioId: scenarioId, plannedTaskId },
    });

    if (!existing || existing.expiresAt.getTime() <= now.getTime()) {
      throw new RpcException({
        statusCode: 404,
        message: 'Lock not found',
        errorCode: 'lock_not_found',
      });
    }

    existing.holderUserId = toUserId;
    existing.holderHomeTenantId = toHomeTenantId;
    existing.clientId = clientId;
    existing.acquiredAt = now;
    existing.expiresAt = this.expiresAt(now);
    existing = await this.lockRepo.save(existing);
    this.emitLock(existing, 'transfer', actorId);
    return this.toView(existing);
  }

  /**
   * Active lock for a planned task, or null if none / expired.
   */
  async findActive(
    tenantId: number,
    scenarioId: number,
    plannedTaskId: number,
  ): Promise<PlannerItemLockEntity | null> {
    const existing = await this.lockRepo.findOne({
      where: {
        tenantId,
        scheduleScenarioId: scenarioId,
        plannedTaskId,
      },
    });
    if (!existing || existing.expiresAt.getTime() <= Date.now()) {
      return null;
    }
    return existing;
  }

  /**
   * Mutate gate: block writes when another user holds an active lease.
   */
  async assertWritable(
    userId: number,
    hostTenantId: number,
    scenarioId: number,
    plannedTaskId: number,
  ): Promise<void> {
    const existing = await this.lockRepo.findOne({
      where: {
        tenantId: hostTenantId,
        scheduleScenarioId: scenarioId,
        plannedTaskId,
      },
    });
    if (!existing || existing.expiresAt.getTime() <= Date.now()) {
      return;
    }
    if (existing.holderUserId === userId) {
      return;
    }
    throw new RpcException({
      statusCode: 423,
      message: 'Item is locked by another collaborator',
      errorCode: 'item_locked',
      holderUserId: existing.holderUserId,
      expiresAt: existing.expiresAt.toISOString(),
    });
  }

  private expiresAt(from: Date): Date {
    const ttl =
      this.config.get<number>('PLANNER_COLLAB_LOCK_TTL_SEC') ??
      DEFAULT_LOCK_TTL_SEC;
    return new Date(from.getTime() + ttl * 1000);
  }

  private toView(row: PlannerItemLockEntity): PlannerLockView {
    return {
      scenarioId: Number(row.scheduleScenarioId),
      plannedTaskId: Number(row.plannedTaskId),
      holderUserId: row.holderUserId,
      holderHomeTenantId: Number(row.holderHomeTenantId),
      expiresAt: row.expiresAt.toISOString(),
      clientId: row.clientId,
      acquiredAt: row.acquiredAt.toISOString(),
    };
  }

  private emitLock(
    row: PlannerItemLockEntity,
    action: string,
    actorId: number,
  ): void {
    this.events.emit(SCHEDULER_DOMAIN_EVENT_COLLAB_LOCK, {
      tenantId: Number(row.tenantId),
      scenarioId: Number(row.scheduleScenarioId),
      plannedTaskId: Number(row.plannedTaskId),
      holderUserId: row.holderUserId,
      holderHomeTenantId: Number(row.holderHomeTenantId),
      expiresAt: row.expiresAt.toISOString(),
      action,
      actorId,
      actorHomeTenantId: Number(row.holderHomeTenantId),
    });
  }
}
