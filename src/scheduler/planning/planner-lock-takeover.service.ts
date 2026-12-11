import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RpcException } from '@nestjs/microservices';
import { Repository } from 'typeorm';
import { AuthorizationService } from '../../authorization/authorization.service';
import { SCHEDULER_DOMAIN_EVENT_COLLAB_TAKEOVER } from '../constants';
import {
  PlannerCollabTakeoverListDto,
  PlannerCollabTakeoverRequestDto,
  PlannerCollabTakeoverResolveDto,
} from '../dto/planner-human-collab.dto';
import { PlannerLockTakeoverRequestEntity } from '../entities/planner_lock_takeover_request.entity';
import {
  PlannerTakeoverListView,
  PlannerTakeoverView,
} from '../interfaces/planner-human-collab.interface';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';
import { PlannerItemLockService } from './planner-item-lock.service';

@Injectable()
export class PlannerLockTakeoverService {
  constructor(
    private readonly access: PlannerCollaboratorAccessService,
    private readonly locks: PlannerItemLockService,
    private readonly authorization: AuthorizationService,
    private readonly events: EventEmitter2,
    @InjectRepository(PlannerLockTakeoverRequestEntity)
    private readonly takeoverRepo: Repository<PlannerLockTakeoverRequestEntity>,
  ) {}

  async request(
    userId: number,
    dto: PlannerCollabTakeoverRequestDto,
  ): Promise<PlannerTakeoverView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { plannedTaskId: dto.plannedTaskId, need: 'lock' },
    );

    const active = await this.locks.findActive(
      dto.tenantId,
      dto.scenarioId,
      dto.plannedTaskId,
    );
    if (!active) {
      throw new RpcException({
        statusCode: 404,
        message: 'No active lock to take over',
        errorCode: 'lock_not_found',
      });
    }
    if (active.holderUserId === userId) {
      throw new RpcException({
        statusCode: 400,
        message: 'You already hold this lock',
        errorCode: 'takeover_own_lock',
      });
    }

    const existingPending = await this.takeoverRepo.findOne({
      where: {
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: dto.plannedTaskId,
        requesterUserId: userId,
        status: 'pending',
      },
    });
    if (existingPending) {
      return this.toView(existingPending);
    }

    const row = this.takeoverRepo.create({
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scenarioId,
      plannedTaskId: dto.plannedTaskId,
      requesterUserId: userId,
      requesterHomeTenantId: ctx.homeTenantId,
      holderUserId: active.holderUserId,
      status: 'pending',
      resolvedAt: null,
      resolvedBy: null,
    });
    const saved = await this.takeoverRepo.save(row);
    this.emitTakeover(saved, 'request', userId, ctx.homeTenantId);
    return this.toView(saved);
  }

  async resolve(
    userId: number,
    dto: PlannerCollabTakeoverResolveDto,
  ): Promise<PlannerTakeoverView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { need: 'read' },
    );

    const row = await this.takeoverRepo.findOne({
      where: {
        id: dto.requestId,
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
      },
    });
    if (!row) {
      throw new RpcException({
        statusCode: 404,
        message: 'Takeover request not found',
        errorCode: 'takeover_not_found',
      });
    }
    if (row.status !== 'pending') {
      throw new RpcException({
        statusCode: 409,
        message: 'Takeover request is no longer pending',
        errorCode: 'takeover_not_pending',
      });
    }

    await this.assertCanResolve(userId, row.holderUserId);

    const now = new Date();
    if (dto.decision === 'deny') {
      row.status = 'denied';
      row.resolvedAt = now;
      row.resolvedBy = userId;
      const saved = await this.takeoverRepo.save(row);
      this.emitTakeover(saved, 'deny', userId, ctx.homeTenantId);
      return this.toView(saved);
    }

    const active = await this.locks.findActive(
      dto.tenantId,
      dto.scenarioId,
      row.plannedTaskId,
    );
    if (!active || active.holderUserId !== row.holderUserId) {
      row.status = 'expired';
      row.resolvedAt = now;
      row.resolvedBy = userId;
      await this.takeoverRepo.save(row);
      throw new RpcException({
        statusCode: 409,
        message: 'Lock is no longer held by the original holder',
        errorCode: 'takeover_lock_changed',
      });
    }

    await this.locks.transferTo(
      dto.tenantId,
      dto.scenarioId,
      row.plannedTaskId,
      row.requesterUserId,
      Number(row.requesterHomeTenantId),
      dto.clientId ?? `takeover:${row.id}`,
      userId,
    );

    row.status = 'approved';
    row.resolvedAt = now;
    row.resolvedBy = userId;
    const saved = await this.takeoverRepo.save(row);

    // Cancel sibling pending requests for the same item.
    const siblings = await this.takeoverRepo.find({
      where: {
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
        plannedTaskId: row.plannedTaskId,
        status: 'pending',
      },
    });
    for (const sibling of siblings) {
      if (Number(sibling.id) === Number(saved.id)) continue;
      sibling.status = 'cancelled';
      sibling.resolvedAt = now;
      sibling.resolvedBy = userId;
      await this.takeoverRepo.save(sibling);
      this.emitTakeover(sibling, 'cancel', userId, ctx.homeTenantId);
    }

    this.emitTakeover(saved, 'approve', userId, ctx.homeTenantId);
    return this.toView(saved);
  }

  async list(
    userId: number,
    dto: PlannerCollabTakeoverListDto,
  ): Promise<PlannerTakeoverListView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      need: 'read',
    });

    const where: Record<string, unknown> = {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scenarioId,
      status: 'pending',
    };
    if (dto.plannedTaskId != null) {
      where.plannedTaskId = dto.plannedTaskId;
    }

    const rows = await this.takeoverRepo.find({
      where: where as any,
      order: { createdAt: 'ASC' },
      take: 100,
    });

    // Soft-expire pending rows whose lock is gone / holder changed.
    const views: PlannerTakeoverView[] = [];
    for (const row of rows) {
      const active = await this.locks.findActive(
        dto.tenantId,
        dto.scenarioId,
        Number(row.plannedTaskId),
      );
      if (!active || active.holderUserId !== row.holderUserId) {
        row.status = 'expired';
        row.resolvedAt = new Date();
        await this.takeoverRepo.save(row);
        continue;
      }
      views.push(this.toView(row));
    }
    return { requests: views };
  }

  private async assertCanResolve(
    userId: number,
    holderUserId: number,
  ): Promise<void> {
    if (userId === holderUserId) {
      return;
    }
    const allowed = await this.authorization.hasPermissions(userId, [
      'scheduler.collab.takeover_resolve',
    ]);
    if (!allowed) {
      throw new RpcException({
        statusCode: 403,
        message:
          'Only the lock holder or a user with takeover_resolve may decide',
        errorCode: 'takeover_forbidden',
      });
    }
  }

  private toView(row: PlannerLockTakeoverRequestEntity): PlannerTakeoverView {
    return {
      requestId: Number(row.id),
      scenarioId: Number(row.scheduleScenarioId),
      plannedTaskId: Number(row.plannedTaskId),
      requesterUserId: row.requesterUserId,
      requesterHomeTenantId: Number(row.requesterHomeTenantId),
      holderUserId: row.holderUserId,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      resolvedAt: row.resolvedAt ? row.resolvedAt.toISOString() : null,
      resolvedBy: row.resolvedBy,
    };
  }

  private emitTakeover(
    row: PlannerLockTakeoverRequestEntity,
    action: string,
    actorId: number,
    actorHomeTenantId: number,
  ): void {
    this.events.emit(SCHEDULER_DOMAIN_EVENT_COLLAB_TAKEOVER, {
      tenantId: Number(row.tenantId),
      scenarioId: Number(row.scheduleScenarioId),
      plannedTaskId: Number(row.plannedTaskId),
      requestId: Number(row.id),
      status: row.status,
      requesterUserId: row.requesterUserId,
      holderUserId: row.holderUserId,
      action,
      actorId,
      actorHomeTenantId,
    });
  }
}
