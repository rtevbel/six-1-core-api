import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { RpcException } from '@nestjs/microservices';
import { IsNull, Repository } from 'typeorm';
import { SCHEDULER_DOMAIN_EVENT_COLLAB_COMMENT } from '../constants';
import {
  PlannerCollabCommentCreateDto,
  PlannerCollabCommentDeleteDto,
  PlannerCollabCommentListDto,
} from '../dto/planner-human-collab.dto';
import { PlannerItemCommentEntity } from '../entities/planner_item_comment.entity';
import {
  PlannerCommentDeleteView,
  PlannerCommentListView,
  PlannerCommentView,
} from '../interfaces/planner-human-collab.interface';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';

@Injectable()
export class PlannerItemCommentService {
  constructor(
    private readonly access: PlannerCollaboratorAccessService,
    private readonly events: EventEmitter2,
    @InjectRepository(PlannerItemCommentEntity)
    private readonly commentRepo: Repository<PlannerItemCommentEntity>,
  ) {}

  async list(
    userId: number,
    dto: PlannerCollabCommentListDto,
  ): Promise<PlannerCommentListView> {
    await this.access.assertAccess(userId, dto.tenantId, dto.scenarioId, {
      plannedTaskId: dto.plannedTaskId,
      need: 'read',
    });

    const page = dto.page ?? 1;
    const limit = dto.limit ?? 20;
    const where: {
      tenantId: number;
      scheduleScenarioId: number;
      plannedTaskId?: number | ReturnType<typeof IsNull>;
      deletedAt: ReturnType<typeof IsNull>;
    } = {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scenarioId,
      deletedAt: IsNull(),
    };
    if (dto.plannedTaskId != null) {
      where.plannedTaskId = dto.plannedTaskId;
    }

    const [rows, total] = await this.commentRepo.findAndCount({
      where,
      order: { createdAt: 'DESC' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return {
      items: rows.map((r) => this.toView(r)),
      total,
      page,
      limit,
    };
  }

  async create(
    userId: number,
    dto: PlannerCollabCommentCreateDto,
  ): Promise<PlannerCommentView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      {
        plannedTaskId: dto.plannedTaskId ?? undefined,
        need: 'comment',
      },
    );

    const row = this.commentRepo.create({
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scenarioId,
      plannedTaskId: dto.plannedTaskId ?? null,
      authorUserId: userId,
      authorHomeTenantId: ctx.homeTenantId,
      body: dto.body.trim(),
    });
    const saved = await this.commentRepo.save(row);
    this.events.emit(SCHEDULER_DOMAIN_EVENT_COLLAB_COMMENT, {
      tenantId: dto.tenantId,
      scenarioId: dto.scenarioId,
      plannedTaskId: saved.plannedTaskId,
      commentId: Number(saved.id),
      action: 'create',
      actorId: userId,
      actorHomeTenantId: ctx.homeTenantId,
    });
    return this.toView(saved, ctx.collaboratorKind);
  }

  async softDelete(
    userId: number,
    dto: PlannerCollabCommentDeleteDto,
  ): Promise<PlannerCommentDeleteView> {
    const ctx = await this.access.assertAccess(
      userId,
      dto.tenantId,
      dto.scenarioId,
      { need: 'comment' },
    );

    const row = await this.commentRepo.findOne({
      where: {
        id: dto.commentId,
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scenarioId,
      },
    });
    if (!row || row.deletedAt) {
      throw new RpcException({
        statusCode: 404,
        message: 'Comment not found',
        errorCode: 'comment_not_found',
      });
    }

    // Own comment: collab.comment. Others: host scenario.manage (enforced loosely —
    // partners cannot delete others; host manage checked via collaboratorKind for now).
    if (row.authorUserId !== userId && ctx.collaboratorKind !== 'host') {
      throw new RpcException({
        statusCode: 403,
        message: 'Cannot delete another author comment',
        errorCode: 'collaborator_forbidden',
      });
    }

    row.deletedAt = new Date();
    await this.commentRepo.save(row);
    this.events.emit(SCHEDULER_DOMAIN_EVENT_COLLAB_COMMENT, {
      tenantId: dto.tenantId,
      scenarioId: dto.scenarioId,
      plannedTaskId: row.plannedTaskId,
      commentId: Number(row.id),
      action: 'delete',
      actorId: userId,
      actorHomeTenantId: ctx.homeTenantId,
    });
    return { deleted: true };
  }

  private toView(
    row: PlannerItemCommentEntity,
    collaboratorKind?: 'host' | 'partner',
  ): PlannerCommentView {
    return {
      id: Number(row.id),
      scenarioId: Number(row.scheduleScenarioId),
      plannedTaskId:
        row.plannedTaskId == null ? null : Number(row.plannedTaskId),
      authorUserId: row.authorUserId,
      authorHomeTenantId: Number(row.authorHomeTenantId),
      collaboratorKind,
      body: row.body,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
