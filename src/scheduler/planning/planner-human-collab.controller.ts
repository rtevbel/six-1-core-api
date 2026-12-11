import { Controller, ParseIntPipe, UseFilters, UsePipes } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import { AppRpcValidationPipe } from '../../common/pipes/app-rpc-validation.pipe';
import { AppRpcExceptionsFilter } from '../../common/filters/app-rpc-exceptions.filter';
import { RequirePermissions } from '../../authorization/authorization.decorator';
import {
  MICROSERVICE_PLANNER_COLLAB_COMMENT_CREATE_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_COMMENT_DELETE_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_COMMENT_LIST_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_CONFLICT_FORK_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_LOCK_ACQUIRE_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_LOCK_HEARTBEAT_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_LOCK_LIST_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_LOCK_RELEASE_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_PRESENCE_HEARTBEAT_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_PRESENCE_LIST_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_TAKEOVER_LIST_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_TAKEOVER_REQUEST_PATTERN,
  MICROSERVICE_PLANNER_COLLAB_TAKEOVER_RESOLVE_PATTERN,
} from '../constants';
import {
  PlannerCollabCommentCreateDto,
  PlannerCollabCommentDeleteDto,
  PlannerCollabCommentListDto,
  PlannerCollabConflictForkDto,
  PlannerCollabLockAcquireDto,
  PlannerCollabLockHeartbeatDto,
  PlannerCollabLockListDto,
  PlannerCollabLockReleaseDto,
  PlannerCollabPresenceHeartbeatDto,
  PlannerCollabPresenceListDto,
  PlannerCollabTakeoverListDto,
  PlannerCollabTakeoverRequestDto,
  PlannerCollabTakeoverResolveDto,
} from '../dto/planner-human-collab.dto';
import { PlannerCollabPresenceService } from './planner-collab-presence.service';
import { PlannerConflictForkService } from './planner-conflict-fork.service';
import { PlannerItemCommentService } from './planner-item-comment.service';
import { PlannerItemLockService } from './planner-item-lock.service';
import { PlannerLockTakeoverService } from './planner-lock-takeover.service';

/**
 * Phase 2 human collab — presence, locks, comments, takeover (B), conflict fork (C).
 * Separate from partner-invite / guest-portal PlannerCollabController.
 */
@Controller('planner-human-collab')
@UseFilters(AppRpcExceptionsFilter)
export class PlannerHumanCollabController {
  constructor(
    private readonly presence: PlannerCollabPresenceService,
    private readonly locks: PlannerItemLockService,
    private readonly comments: PlannerItemCommentService,
    private readonly takeovers: PlannerLockTakeoverService,
    private readonly conflictFork: PlannerConflictForkService,
  ) {}

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_PRESENCE_HEARTBEAT_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  presenceHeartbeat(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabPresenceHeartbeatDto,
  ) {
    return this.presence.heartbeat(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_PRESENCE_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  presenceList(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabPresenceListDto,
  ) {
    return this.presence.list(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_LOCK_ACQUIRE_PATTERN)
  @RequirePermissions('scheduler.collab.lock')
  @UsePipes(AppRpcValidationPipe)
  lockAcquire(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabLockAcquireDto,
  ) {
    // override also requires scheduler.collab.lock_override — enforced when
    // gateway/guard supports multi-perm; service rejects partner override.
    return this.locks.acquire(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_LOCK_RELEASE_PATTERN)
  @RequirePermissions('scheduler.collab.lock')
  @UsePipes(AppRpcValidationPipe)
  lockRelease(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabLockReleaseDto,
  ) {
    return this.locks.release(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_LOCK_HEARTBEAT_PATTERN)
  @RequirePermissions('scheduler.collab.lock')
  @UsePipes(AppRpcValidationPipe)
  lockHeartbeat(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabLockHeartbeatDto,
  ) {
    return this.locks.heartbeat(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_LOCK_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  lockList(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabLockListDto,
  ) {
    return this.locks.list(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_COMMENT_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  commentList(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabCommentListDto,
  ) {
    return this.comments.list(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_COMMENT_CREATE_PATTERN)
  @RequirePermissions('scheduler.collab.comment')
  @UsePipes(AppRpcValidationPipe)
  commentCreate(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabCommentCreateDto,
  ) {
    return this.comments.create(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_COMMENT_DELETE_PATTERN)
  @RequirePermissions('scheduler.collab.comment')
  @UsePipes(AppRpcValidationPipe)
  commentDelete(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabCommentDeleteDto,
  ) {
    return this.comments.softDelete(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_TAKEOVER_REQUEST_PATTERN)
  @RequirePermissions('scheduler.collab.lock')
  @UsePipes(AppRpcValidationPipe)
  takeoverRequest(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabTakeoverRequestDto,
  ) {
    return this.takeovers.request(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_TAKEOVER_RESOLVE_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  takeoverResolve(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabTakeoverResolveDto,
  ) {
    // Holder may resolve without takeover_resolve; managers need that perm — service enforces.
    return this.takeovers.resolve(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_TAKEOVER_LIST_PATTERN)
  @RequirePermissions('scheduler.read')
  @UsePipes(AppRpcValidationPipe)
  takeoverList(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabTakeoverListDto,
  ) {
    return this.takeovers.list(userId, dto);
  }

  @MessagePattern(MICROSERVICE_PLANNER_COLLAB_CONFLICT_FORK_PATTERN)
  @RequirePermissions('scheduler.scenario.manage')
  @UsePipes(AppRpcValidationPipe)
  conflictForkCreate(
    @Payload('userId', ParseIntPipe) userId: number,
    @Payload('data') dto: PlannerCollabConflictForkDto,
  ) {
    return this.conflictFork.fork(userId, dto);
  }
}
