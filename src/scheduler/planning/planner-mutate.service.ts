import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RpcException } from '@nestjs/microservices';
import { In, Repository } from 'typeorm';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { SchedulingRequirementsService } from '../requirements/scheduling-requirements.service';
import { ScheduleScenariosService } from '../scenarios/schedule-scenarios.service';
import { ScenarioPlanningService } from './scenario-planning.service';
import { ConstraintCapacityEngine } from '../constraints/constraint-capacity.engine';
import { ConstraintConflictCode } from '../constraints/constraint.codes';
import { ConstraintConflict } from '../constraints/constraint.types';
import { ScenarioPlannedTaskEntity } from '../entities/scenario_planned_task.entity';
import { ScheduleConstraintEventEntity } from '../entities/schedule_constraint_event.entity';
import { TaskEntity } from '../../projects/tasks/entities/task.entity';
import { toIso } from '../scenarios/scenario-lifecycle.mapper';
import {
  PlannerAssessDto,
  PlannerImpactApplyDto,
  PlannerSuggestDto,
  PlannerTaskRemoveDto,
  PlannerTaskUpsertDto,
} from '../dto/planner-mutate.dto';
import {
  PlannerDependencySetDto,
  PlannerTaskMergeDto,
  PlannerTaskSplitDto,
} from '../dto/planner-phase-dock.dto';
import {
  PlannerAssessView,
  PlannerConflictSummary,
  PlannerImpactApplyAction,
  PlannerImpactApplyView,
  PlannerPlannedTaskView,
  PlannerSuggestSlotView,
  PlannerSuggestView,
  PlannerTaskRemoveView,
  PlannerTaskUpsertView,
} from '../interfaces/planner-mutate.interface';
import {
  PlannerDependencySetView,
  PlannerTaskMergeView,
  PlannerTaskSplitView,
} from '../interfaces/planner-phase-dock.interface';
import { PlannerSheetExtras } from '../interfaces/planner-sheet-extras.interface';
import { PlannerPeopleService } from './planner-people.service';
import {
  normalizeSheetExtras,
  sheetExtrasFromEntity,
} from './planner-sheet-extras.util';
import { ScenarioPlanningKind } from '../constants';

const DEFAULT_SEARCH_DAYS = 14;
const DEFAULT_SLOT_LIMIT = 10;
const DEFAULT_DURATION_MS = 4 * 60 * 60 * 1000;
const SLOT_HOURS_UTC = [8, 9, 10, 13, 14];

/**
 * Planner mutate APIs: task sheet upsert/assess/suggest and Impact Apply.
 */
@Injectable()
export class PlannerMutateService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    private readonly requirements: SchedulingRequirementsService,
    private readonly scenarios: ScheduleScenariosService,
    private readonly planning: ScenarioPlanningService,
    private readonly constraints: ConstraintCapacityEngine,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    @InjectRepository(ScheduleConstraintEventEntity)
    private readonly constraintEventRepo: Repository<ScheduleConstraintEventEntity>,
    private readonly people: PlannerPeopleService,
  ) {}

  async upsertTask(
    userId: number,
    dto: PlannerTaskUpsertDto,
  ): Promise<PlannerTaskUpsertView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);
    const start = new Date(dto.plannedStartUtc);
    const end = new Date(dto.plannedEndUtc);
    let resourceId = dto.resourceId ?? null;
    if (dto.tenantUserId != null && resourceId == null) {
      resourceId = await this.people.findHumanResourceIdForTenantUser(
        dto.tenantId,
        dto.tenantUserId,
      );
    }
    const shifts =
      dto.tenantUserId != null || resourceId != null
        ? [
            {
              sequenceNo: 1,
              tenantUserId: dto.tenantUserId ?? null,
              resourceId,
              plannedStartUtc: start,
              plannedEndUtc: end,
            },
          ]
        : undefined;

    const sheetExtras =
      dto.sheetExtras === undefined
        ? undefined
        : normalizeSheetExtras(dto.sheetExtras);

    const shared = {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      plannedStartUtc: start,
      plannedEndUtc: end,
      tzUsed: dto.tzUsed,
      priority: dto.priority,
      taskStatusId: dto.taskStatusId,
      notes: dto.notes,
      planningKind: dto.planningKind,
      deadlineUtc:
        dto.deadlineUtc === undefined
          ? undefined
          : dto.deadlineUtc
            ? new Date(dto.deadlineUtc)
            : null,
      isPlanned: dto.isPlanned,
      isReady: dto.isReady,
      readyPct: dto.readyPct,
      planningPhase: dto.planningPhase,
      isMilestone: dto.isMilestone,
      taskName: dto.taskName,
      expectedRevision: dto.expectedRevision,
      sheetExtras,
      teamId: dto.teamId,
      shifts,
    };

    const creating = dto.taskId == null;
    if (creating) {
      if (dto.projectId == null) {
        throw new RpcException({
          statusCode: 400,
          message: 'projectId is required when creating a planned task',
        });
      }
      const name = dto.taskName?.trim();
      if (!name) {
        throw new RpcException({
          statusCode: 400,
          message: 'taskName is required when creating a planned task',
        });
      }
    }

    const result = creating
      ? await this.planning.createAndUpsertPlannedTask(userId, {
          ...shared,
          projectId: dto.projectId!,
          taskName: dto.taskName!.trim(),
        })
      : await this.planning.upsertPlannedTask(userId, {
          ...shared,
          taskId: dto.taskId!,
        });

    const taskId = result.plannedTask.taskId;
    const extrasForConflict =
      sheetExtras ??
      sheetExtrasFromEntity(result.plannedTask.sheetExtras) ??
      normalizeSheetExtras({});
    const conflicts = [
      ...result.conflicts,
      ...this.sheetExtraConflicts(
        taskId,
        result.plannedTask.planningKind,
        extrasForConflict,
      ),
    ];

    return {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId,
      revision: result.revision,
      plannedTask: this.mapPlannedTaskView(result.plannedTask),
      conflicts,
      conflictSummary: this.summarize(conflicts),
    };
  }

  async removeTask(
    userId: number,
    dto: PlannerTaskRemoveDto,
  ): Promise<PlannerTaskRemoveView> {
    const result = await this.planning.removePlannedTask(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId: dto.taskId,
      expectedRevision: dto.expectedRevision,
    });
    return {
      removed: result.removed,
      revision: result.revision,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId: dto.taskId,
    };
  }

  async splitTask(
    userId: number,
    dto: PlannerTaskSplitDto,
  ): Promise<PlannerTaskSplitView> {
    const result = await this.planning.splitPlannedTask(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId: dto.taskId,
      splitAtUtc: new Date(dto.splitAtUtc),
      expectedRevision: dto.expectedRevision,
    });
    return {
      revision: result.revision,
      scheduleScenarioId: dto.scheduleScenarioId,
      original: {
        taskId: result.original.taskId,
        plannedStartUtc:
          toIso(result.original.plannedStartUtc) ?? new Date(0).toISOString(),
        plannedEndUtc:
          toIso(result.original.plannedEndUtc) ?? new Date(0).toISOString(),
      },
      created: {
        taskId: result.createdTaskId,
        plannedStartUtc:
          toIso(result.created.plannedStartUtc) ?? new Date(0).toISOString(),
        plannedEndUtc:
          toIso(result.created.plannedEndUtc) ?? new Date(0).toISOString(),
      },
    };
  }

  async mergeTasks(
    userId: number,
    dto: PlannerTaskMergeDto,
  ): Promise<PlannerTaskMergeView> {
    const result = await this.planning.mergePlannedTasks(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      keepTaskId: dto.keepTaskId,
      absorbTaskId: dto.absorbTaskId,
      expectedRevision: dto.expectedRevision,
    });
    return {
      revision: result.revision,
      scheduleScenarioId: dto.scheduleScenarioId,
      keepTaskId: dto.keepTaskId,
      absorbTaskId: dto.absorbTaskId,
      plannedStartUtc:
        toIso(result.keep.plannedStartUtc) ?? new Date(0).toISOString(),
      plannedEndUtc:
        toIso(result.keep.plannedEndUtc) ?? new Date(0).toISOString(),
    };
  }

  async setDependency(
    userId: number,
    dto: PlannerDependencySetDto,
  ): Promise<PlannerDependencySetView> {
    const result = await this.planning.setOverlayDependency(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      fromTaskId: dto.fromTaskId,
      toTaskId: dto.toTaskId,
      dependencyType: dto.dependencyType,
      lagDays: dto.lagDays,
      expectedRevision: dto.expectedRevision,
    });
    return {
      revision: result.revision,
      scheduleScenarioId: dto.scheduleScenarioId,
      fromTaskId: dto.fromTaskId,
      toTaskId: dto.toTaskId,
      dependencyType: dto.dependencyType,
      lagDays: dto.lagDays ?? 0,
    };
  }

  /**
   * Impact Apply: upsert overlay + append schedule_constraint_events.
   * Needs-attention KPI stays live-assess driven — events are audit only.
   */
  async applyImpact(
    userId: number,
    dto: PlannerImpactApplyDto,
  ): Promise<PlannerImpactApplyView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);
    const scenario = await this.scenarios.findOne(
      userId,
      dto.scheduleScenarioId,
      dto.tenantId,
    );

    const existing = (
      await this.planning.findPlannedTasks(userId, {
        tenantId: dto.tenantId,
        scheduleScenarioId: dto.scheduleScenarioId,
      })
    ).find((p) => p.taskId === dto.taskId);

    const beforeWindows = existing
      ? {
          [String(dto.taskId)]: {
            plannedStartUtc: toIso(existing.plannedStartUtc),
            plannedEndUtc: toIso(existing.plannedEndUtc),
            tenantUserId: existing.shifts?.[0]?.tenantUserId ?? null,
            resourceId: existing.shifts?.[0]?.resourceId ?? null,
          },
        }
      : null;

    const upserted = await this.upsertTask(userId, dto);
    const action = this.resolveImpactAction(
      upserted.conflictSummary,
      !!dto.acknowledgeOverride,
    );

    const impactTaskId = upserted.taskId;
    const afterWindows = {
      [String(impactTaskId)]: {
        plannedStartUtc: upserted.plannedTask.plannedStartUtc,
        plannedEndUtc: upserted.plannedTask.plannedEndUtc,
        tenantUserId: upserted.plannedTask.tenantUserId,
        resourceId: upserted.plannedTask.resourceId,
      },
    };

    const resourceIds = [
      ...new Set(
        [
          upserted.plannedTask.resourceId,
          ...(upserted.conflicts
            .map((c) =>
              typeof c.details?.resourceId === 'number'
                ? c.details.resourceId
                : null,
            )
            .filter((id): id is number => id != null)),
        ].filter((id): id is number => id != null),
      ),
    ];

    const event = this.constraintEventRepo.create({
      tenantId: dto.tenantId,
      schedulingRequirementId: scenario.schedulingRequirementId,
      scheduleScenarioId: dto.scheduleScenarioId,
      action,
      conflictCodes: upserted.conflicts.map((c) => c.code),
      taskIds: [impactTaskId],
      resourceIds: resourceIds.length ? resourceIds : null,
      beforeWindows,
      afterWindows,
      actorId: userId,
      actorType: 'human',
      reason: dto.reason ?? null,
    });
    const saved = await this.constraintEventRepo.save(event);

    return {
      ...upserted,
      action,
      scheduleConstraintEventId: saved.scheduleConstraintEventId,
    };
  }

  private resolveImpactAction(
    summary: PlannerConflictSummary,
    acknowledgeOverride: boolean,
  ): PlannerImpactApplyAction {
    if (summary.hard === 0 && summary.soft === 0) {
      return 'resolved';
    }
    if (acknowledgeOverride && summary.hard > 0) {
      return 'overridden';
    }
    return 'applied_with_issues';
  }

  async assess(
    userId: number,
    dto: PlannerAssessDto,
  ): Promise<PlannerAssessView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);
    const scenario = await this.scenarios.findOne(
      userId,
      dto.scheduleScenarioId,
      dto.tenantId,
    );
    const requirement = await this.requirements.findOneOrFail(
      scenario.schedulingRequirementId,
      dto.tenantId,
    );
    const plannedTasks = await this.planning.findPlannedTasks(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
    });

    const start = new Date(dto.plannedStartUtc);
    const end = new Date(dto.plannedEndUtc);
    const conflicts = await this.collectPlacementConflicts({
      tenantId: dto.tenantId,
      taskId: dto.taskId,
      start,
      end,
      tenantUserId: dto.tenantUserId ?? null,
      resourceId: dto.resourceId ?? null,
      horizonStartUtc: requirement.horizonStartUtc,
      horizonEndUtc: requirement.horizonEndUtc,
      plannedTasks,
      excludeTaskId: dto.taskId,
    });

    const existing = plannedTasks.find((p) => p.taskId === dto.taskId);
    const planningKind: ScenarioPlanningKind =
      dto.planningKind ?? existing?.planningKind ?? 'task';
    const extras =
      dto.sheetExtras !== undefined
        ? normalizeSheetExtras(dto.sheetExtras)
        : sheetExtrasFromEntity(existing?.sheetExtras) ??
          normalizeSheetExtras({});
    conflicts.push(
      ...this.sheetExtraConflicts(dto.taskId, planningKind, extras),
    );

    const summary = this.summarize(conflicts);
    return {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId: dto.taskId,
      ok: summary.hard === 0,
      conflicts,
      conflictSummary: summary,
    };
  }

  async suggest(
    userId: number,
    dto: PlannerSuggestDto,
  ): Promise<PlannerSuggestView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);
    const scenario = await this.scenarios.findOne(
      userId,
      dto.scheduleScenarioId,
      dto.tenantId,
    );
    const requirement = await this.requirements.findOneOrFail(
      scenario.schedulingRequirementId,
      dto.tenantId,
    );
    const plannedTasks = await this.planning.findPlannedTasks(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
    });

    const durationMs = await this.resolveDurationMs(dto, plannedTasks);
    const searchDays = dto.searchDays ?? DEFAULT_SEARCH_DAYS;
    const limit = dto.limit ?? DEFAULT_SLOT_LIMIT;
    const searchStart = dto.searchStartUtc
      ? new Date(dto.searchStartUtc)
      : new Date();

    const candidates = await this.resolveCandidateAssignees(
      dto,
      plannedTasks,
      requirement.schedulingRequirementId,
    );

    const slots: PlannerSuggestSlotView[] = [];
    const dayMs = 24 * 60 * 60 * 1000;

    for (let day = 0; day < searchDays && slots.length < limit * 3; day++) {
      const dayBase = new Date(searchStart.getTime() + day * dayMs);
      for (const hour of SLOT_HOURS_UTC) {
        const start = new Date(
          Date.UTC(
            dayBase.getUTCFullYear(),
            dayBase.getUTCMonth(),
            dayBase.getUTCDate(),
            hour,
            0,
            0,
            0,
          ),
        );
        if (start < searchStart) continue;
        const end = new Date(start.getTime() + durationMs);
        if (
          requirement.horizonEndUtc &&
          end > new Date(requirement.horizonEndUtc)
        ) {
          continue;
        }

        for (const candidate of candidates) {
          if (slots.length >= limit * 3) break;
          const conflicts = await this.collectPlacementConflicts({
            tenantId: dto.tenantId,
            taskId: dto.taskId,
            start,
            end,
            tenantUserId: candidate.tenantUserId,
            resourceId: candidate.resourceId,
            horizonStartUtc: requirement.horizonStartUtc,
            horizonEndUtc: requirement.horizonEndUtc,
            plannedTasks,
            excludeTaskId: dto.taskId,
          });
          const summary = this.summarize(conflicts);
          if (summary.hard > 0) continue;
          slots.push({
            startUtc: start.toISOString(),
            endUtc: end.toISOString(),
            tenantUserId: candidate.tenantUserId,
            resourceId: candidate.resourceId,
            hardCount: summary.hard,
            softCount: summary.soft,
          });
        }
      }
    }

    slots.sort((a, b) => {
      if (a.softCount !== b.softCount) return a.softCount - b.softCount;
      return a.startUtc.localeCompare(b.startUtc);
    });

    return {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      taskId: dto.taskId,
      slots: slots.slice(0, limit),
    };
  }

  private async resolveDurationMs(
    dto: PlannerSuggestDto,
    plannedTasks: ScenarioPlannedTaskEntity[],
  ): Promise<number> {
    if (dto.durationMs != null && dto.durationMs > 0) {
      return dto.durationMs;
    }
    const existing = plannedTasks.find((p) => p.taskId === dto.taskId);
    if (existing) {
      const ms =
        existing.plannedEndUtc.getTime() - existing.plannedStartUtc.getTime();
      if (ms > 0) return ms;
    }
    const task = await this.taskRepo.findOne({
      where: { taskId: dto.taskId, tenantId: dto.tenantId },
    });
    if (task?.estimatedDuration && Number(task.estimatedDuration) > 0) {
      return Number(task.estimatedDuration) * 60 * 1000;
    }
    return DEFAULT_DURATION_MS;
  }

  private async resolveCandidateAssignees(
    dto: PlannerSuggestDto,
    plannedTasks: ScenarioPlannedTaskEntity[],
    schedulingRequirementId: number,
  ): Promise<
    Array<{ tenantUserId: number | null; resourceId: number | null }>
  > {
    if (dto.tenantUserId != null || dto.resourceId != null) {
      return [
        {
          tenantUserId: dto.tenantUserId ?? null,
          resourceId: dto.resourceId ?? null,
        },
      ];
    }

    const userIds = new Set<number>();
    for (const pt of plannedTasks) {
      for (const shift of pt.shifts ?? []) {
        if (shift.tenantUserId != null) userIds.add(shift.tenantUserId);
      }
    }

    const requirementEntity = await this.requirements.findOneOrFail(
      schedulingRequirementId,
      dto.tenantId,
    );
    const scopedTaskIds =
      await this.requirements.resolveScopedTaskIds(requirementEntity);
    if (scopedTaskIds.length) {
      const tasks = await this.taskRepo.find({
        where: { tenantId: dto.tenantId, taskId: In(scopedTaskIds) },
      });
      for (const t of tasks) {
        if (t.primaryAssigneeId != null) userIds.add(t.primaryAssigneeId);
      }
    }

    const candidates: Array<{
      tenantUserId: number | null;
      resourceId: number | null;
    }> = [...userIds].map((tenantUserId) => ({
      tenantUserId,
      resourceId: null,
    }));
    if (!candidates.length) {
      candidates.push({ tenantUserId: null, resourceId: null });
    }
    return candidates;
  }

  private async collectPlacementConflicts(input: {
    tenantId: number;
    taskId: number;
    start: Date;
    end: Date;
    tenantUserId: number | null;
    resourceId: number | null;
    horizonStartUtc: Date;
    horizonEndUtc: Date;
    plannedTasks: ScenarioPlannedTaskEntity[];
    excludeTaskId: number;
  }): Promise<ConstraintConflict[]> {
    if (
      Number.isNaN(input.start.getTime()) ||
      Number.isNaN(input.end.getTime()) ||
      input.end.getTime() <= input.start.getTime()
    ) {
      throw new RpcException({
        statusCode: 400,
        message: 'plannedEndUtc must be after plannedStartUtc',
      });
    }

    const conflicts: ConstraintConflict[] = [];
    const parent = await this.constraints.validatePlacement({
      tenantId: input.tenantId,
      taskId: input.taskId,
      startUtc: input.start,
      endUtc: input.end,
      mode: 'parent_window',
      horizonStartUtc: input.horizonStartUtc,
      horizonEndUtc: input.horizonEndUtc,
    });
    conflicts.push(...parent.hard, ...parent.soft);

    if (input.tenantUserId == null && input.resourceId == null) {
      conflicts.push({
        code: ConstraintConflictCode.UNASSIGNED,
        severity: 'soft',
        message: 'Planned task has no assignee',
        details: { taskId: input.taskId },
      });
    } else {
      const scenarioBusy = this.buildScenarioBusy(
        input.plannedTasks,
        input.excludeTaskId,
      );
      const shift = await this.constraints.validatePlacement({
        tenantId: input.tenantId,
        taskId: input.taskId,
        tenantUserId: input.tenantUserId,
        resourceId: input.resourceId,
        startUtc: input.start,
        endUtc: input.end,
        mode: 'shift',
        horizonStartUtc: input.horizonStartUtc,
        horizonEndUtc: input.horizonEndUtc,
        useScenarioBusy: true,
        scenarioBusyIntervals: scenarioBusy,
        placementKey: `assess:${input.taskId}`,
      });
      conflicts.push(...shift.hard, ...shift.soft);
    }

    return conflicts;
  }

  private buildScenarioBusy(
    plannedTasks: ScenarioPlannedTaskEntity[],
    excludeTaskId: number,
  ) {
    const intervals: Array<{
      key: string;
      tenantUserId?: number | null;
      resourceId?: number | null;
      startUtc: Date;
      endUtc: Date;
    }> = [];
    for (const pt of plannedTasks) {
      if (pt.taskId === excludeTaskId) continue;
      for (const shift of pt.shifts ?? []) {
        intervals.push({
          key: `shift:${pt.taskId}:${shift.sequenceNo}`,
          tenantUserId: shift.tenantUserId,
          resourceId: shift.resourceId,
          startUtc: shift.plannedStartUtc,
          endUtc: shift.plannedEndUtc,
        });
      }
      for (const assignment of pt.assignments ?? []) {
        intervals.push({
          key: `assignment:${pt.taskId}:${assignment.resourceId}:${assignment.assignedStart.getTime()}`,
          resourceId: assignment.resourceId,
          startUtc: assignment.assignedStart,
          endUtc: assignment.assignedEnd,
        });
      }
    }
    return intervals;
  }

  private mapPlannedTaskView(
    row: ScenarioPlannedTaskEntity,
  ): PlannerPlannedTaskView {
    const shift = row.shifts?.[0];
    return {
      scenarioPlannedTaskId: row.scenarioPlannedTaskId,
      taskId: row.taskId,
      plannedStartUtc: toIso(row.plannedStartUtc) ?? new Date(0).toISOString(),
      plannedEndUtc: toIso(row.plannedEndUtc) ?? new Date(0).toISOString(),
      tzUsed: row.tzUsed,
      tenantUserId: shift?.tenantUserId ?? null,
      resourceId: shift?.resourceId ?? null,
      teamId: row.teamId ?? null,
      planningKind: row.planningKind,
      planningPhase: (row.planningPhase ?? 'plan') as PlannerPlannedTaskView['planningPhase'],
      deadlineUtc: toIso(row.deadlineUtc),
      notes: row.notes,
      isPlanned: !!row.isPlanned,
      isReady: !!row.isReady,
      readyPct: row.readyPct ?? 0,
      isMilestone: !!row.isMilestone,
      priority: row.priority,
      taskStatusId: row.taskStatusId,
      sheetExtras: sheetExtrasFromEntity(row.sheetExtras),
    };
  }

  private sheetExtraConflicts(
    taskId: number,
    planningKind: ScenarioPlanningKind,
    extras: PlannerSheetExtras,
  ): ConstraintConflict[] {
    if (
      planningKind === 'external' &&
      (!extras.partnerRecordKeys || extras.partnerRecordKeys.length === 0)
    ) {
      return [
        {
          code: ConstraintConflictCode.PARTNER_MISSING,
          severity: 'hard',
          message: 'Work block requires at least one responsible partner',
          details: { taskId },
        },
      ];
    }
    return [];
  }

  private summarize(conflicts: ConstraintConflict[]): PlannerConflictSummary {
    return {
      hard: conflicts.filter((c) => c.severity === 'hard').length,
      soft: conflicts.filter((c) => c.severity === 'soft').length,
    };
  }
}
