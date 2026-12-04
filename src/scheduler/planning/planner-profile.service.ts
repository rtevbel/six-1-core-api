import { Injectable } from '@nestjs/common';
import { RpcException } from '@nestjs/microservices';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { TenantUsersService } from '../../tenants/tenant_users/tenant_users.service';
import { TenantConfigurationsEntity } from '../../tenants/tenant_configurations/entities/tenant_configuration.entity';
import { TenantWorkingHoursEntity } from '../../tenants/tenant_working_hours/entities/tenant_working_hour.entity';
import { TenantOffDaysEntity } from '../../tenants/tenant_off_days/entities/tenant_off_day.entity';
import { TenantUserConfigurationsEntity } from '../../tenants/tenant_users/tenant_user_configurations/entities/tenant_user_configuration.entity';
import { TenantUserWorkingHoursEntity } from '../../tenants/tenant_users/tenant_user_working_hours/entities/tenant_user_working_hour.entity';
import { TenantUserOffDaysEntity } from '../../tenants/tenant_users/tenant_user_off_days/entities/tenant_user_off_day.entity';
import { TenantUsersEntity } from '../../tenants/tenant_users/entities/tenant_user.entity';
import { TenantTeamEntity } from '../../tenants/tenant_teams/entities/tenant_team.entity';
import { TenantTeamMemberEntity } from '../../tenants/tenant_teams/tenant_team_members/entities/tenant_team_member.entity';
import { TaskEntity } from '../../projects/tasks/entities/task.entity';
import { ProjectEntity } from '../../projects/entities/project.entity';
import { ConstraintConflictCode } from '../constraints/constraint.codes';
import { ConstraintConflict } from '../constraints/constraint.types';
import {
  PLANNER_PROCESS_RUN_ACTIONS,
  PlannerProcessRunAction,
} from '../constants';
import {
  PlannerSubjectProfileQueryDto,
  PlannerTaskDetailQueryDto,
  PlannerTenantProfileQueryDto,
} from '../dto/planner-profile.dto';
import {
  PlannerBusyWindowView,
  PlannerCalendarSource,
  PlannerOffDayView,
  PlannerSchedulingStatus,
  PlannerSubjectProfileView,
  PlannerTaskAllocationView,
  PlannerTaskDetailView,
  PlannerTenantProfileView,
  PlannerWorkingHourSlotView,
} from '../interfaces/planner-profile.interface';
import { PlannerProcessRunView } from '../interfaces/planner-phase-dock.interface';
import { ScenarioPlannedTaskEntity } from '../entities/scenario_planned_task.entity';
import { ScheduleScenarioEntity } from '../entities/schedule_scenario.entity';
import { ScenarioPlanningService } from './scenario-planning.service';
import {
  normalizePlanningPhase,
  normalizeReadyPct,
} from './planner-dock-templates';
import { sheetExtrasFromEntity } from './planner-sheet-extras.util';
import { NO_RECORD_FOUND_MESSAGE } from '../../common/constants';

const DEFAULT_OFF_DAYS_LIMIT = 90;
const MS_PER_HOUR = 60 * 60 * 1000;

const PROCESS_ACTION_LABELS: Record<PlannerProcessRunAction, string> = {
  start_planning: 'Start Planning',
  material_check: 'Material Check',
  equipment_check: 'Equipment Check',
  capacity_check: 'Capacity Check',
  dispatch_start: 'Dispatch',
};

/**
 * Planner profile + integrated task-detail reads (PL-06 / PL-07 / PL-08).
 */
@Injectable()
export class PlannerProfileService {
  constructor(
    private readonly tenantUsers: TenantUsersService,
    private readonly planning: ScenarioPlanningService,
    @InjectRepository(ScheduleScenarioEntity)
    private readonly scenarioRepo: Repository<ScheduleScenarioEntity>,
    @InjectRepository(TenantConfigurationsEntity)
    private readonly tenantConfigRepo: Repository<TenantConfigurationsEntity>,
    @InjectRepository(TenantWorkingHoursEntity)
    private readonly tenantHoursRepo: Repository<TenantWorkingHoursEntity>,
    @InjectRepository(TenantOffDaysEntity)
    private readonly tenantOffDaysRepo: Repository<TenantOffDaysEntity>,
    @InjectRepository(TenantUserConfigurationsEntity)
    private readonly userConfigRepo: Repository<TenantUserConfigurationsEntity>,
    @InjectRepository(TenantUserWorkingHoursEntity)
    private readonly userHoursRepo: Repository<TenantUserWorkingHoursEntity>,
    @InjectRepository(TenantUserOffDaysEntity)
    private readonly userOffDaysRepo: Repository<TenantUserOffDaysEntity>,
    @InjectRepository(TenantUsersEntity)
    private readonly tenantUserRepo: Repository<TenantUsersEntity>,
    @InjectRepository(TenantTeamEntity)
    private readonly teamRepo: Repository<TenantTeamEntity>,
    @InjectRepository(TenantTeamMemberEntity)
    private readonly teamMemberRepo: Repository<TenantTeamMemberEntity>,
    @InjectRepository(TaskEntity)
    private readonly taskRepo: Repository<TaskEntity>,
    @InjectRepository(ProjectEntity)
    private readonly projectRepo: Repository<ProjectEntity>,
  ) {}

  async getTenantProfile(
    userId: number,
    dto: PlannerTenantProfileQueryDto,
  ): Promise<PlannerTenantProfileView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);

    const config = await this.tenantConfigRepo.findOne({
      where: { tenantId: dto.tenantId },
    });
    const workingHours = await this.mapWorkingHours(
      await this.tenantHoursRepo.find({
        where: { tenantId: dto.tenantId },
        order: { dayOfWeek: 'ASC', startTime: 'ASC' },
      }),
    );
    const offDays = await this.loadTenantOffDays(dto);

    return {
      tenantId: dto.tenantId,
      timezone: config?.timezone || 'UTC',
      weekStartDay: config?.weekStartDay || 'Monday',
      workingHours,
      offDays,
    };
  }

  async getSubjectProfile(
    userId: number,
    dto: PlannerSubjectProfileQueryDto,
  ): Promise<PlannerSubjectProfileView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);

    if (dto.subjectType === 'user') {
      return this.getUserSubjectProfile(userId, dto);
    }
    return this.getTeamSubjectProfile(userId, dto);
  }

  async getTaskDetail(
    userId: number,
    dto: PlannerTaskDetailQueryDto,
  ): Promise<PlannerTaskDetailView> {
    await this.tenantUsers.assertTenantAccess(userId, dto.tenantId);

    const scenario = await this.loadScenario(
      dto.scheduleScenarioId,
      dto.tenantId,
    );

    const task = await this.taskRepo.findOne({
      where: { taskId: dto.taskId, tenantId: dto.tenantId },
    });
    if (!task) {
      throw new RpcException({
        statusCode: 404,
        message: 'Task not found',
      });
    }

    const plannedTasks = await this.planning.findPlannedTasks(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
    });
    const planned = plannedTasks.find((row) => row.taskId === dto.taskId);

    let projectName: string | null = null;
    if (task.projectId) {
      const project = await this.projectRepo.findOne({
        where: { projectId: task.projectId, tenantId: dto.tenantId },
      });
      projectName = project?.name ?? null;
    }

    const startDateUtc = planned?.plannedStartUtc
      ? planned.plannedStartUtc.toISOString()
      : null;
    const endDateUtc = planned?.plannedEndUtc
      ? planned.plannedEndUtc.toISOString()
      : null;
    const plannedDurationHours =
      planned?.plannedStartUtc && planned?.plannedEndUtc
        ? roundHours(
            planned.plannedEndUtc.getTime() - planned.plannedStartUtc.getTime(),
          )
        : null;
    const workingHours =
      plannedDurationHours ??
      (task.effortHours != null ? Number(task.effortHours) : null);

    const primaryShift = (planned?.shifts ?? []).find(
      (s) => s.tenantUserId != null || s.resourceId != null,
    );
    const allocations = this.mapAllocations(planned);
    const conflicts = this.buildTaskConflicts(planned);
    const hard = conflicts.filter((c) => c.severity === 'hard').length;
    const soft = conflicts.filter((c) => c.severity === 'soft').length;

    const activityItems = this.mapProcessRuns(
      scenario.processRuns,
      dto.taskId,
    );

    return {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
      revision: scenario.revision,
      taskId: dto.taskId,
      sections: {
        basic: {
          taskId: task.taskId,
          name: task.name,
          description: task.description ?? null,
          projectId: task.projectId ?? null,
          projectName,
          startDateUtc,
          workingHours,
          planningKind: planned?.planningKind ?? 'task',
          deadlineUtc: planned?.deadlineUtc
            ? planned.deadlineUtc.toISOString()
            : task.finishConstraintUtc
              ? task.finishConstraintUtc.toISOString()
              : null,
        },
        planningStatus: {
          readyPct: normalizeReadyPct(planned?.readyPct),
          planningPhase: normalizePlanningPhase(planned?.planningPhase),
          plannedDurationHours,
          schedulingStatus: this.resolveSchedulingStatus(planned),
          isMilestone: Boolean(planned?.isMilestone ?? false),
          isReady: Boolean(planned?.isReady ?? false),
        },
        scheduling: {
          tenantUserId: primaryShift?.tenantUserId ?? null,
          resourceId: primaryShift?.resourceId ?? null,
          allocations,
          conflicts,
          conflictSummary: { hard, soft },
          sheetExtras: sheetExtrasFromEntity(planned?.sheetExtras),
        },
        actions: {
          available: PLANNER_PROCESS_RUN_ACTIONS.map((action) => ({
            action,
            label: PROCESS_ACTION_LABELS[action],
          })),
        },
        activityLog: {
          items: activityItems,
        },
      },
    };
  }

  private async getUserSubjectProfile(
    userId: number,
    dto: PlannerSubjectProfileQueryDto,
  ): Promise<PlannerSubjectProfileView> {
    const tenantUser = await this.tenantUserRepo.findOne({
      where: { tenantUserId: dto.subjectId, tenantId: dto.tenantId },
      relations: ['user'],
    });
    if (!tenantUser) {
      throw new RpcException({
        statusCode: 404,
        message: 'Tenant user not found',
      });
    }

    const tenantProfile = await this.getTenantProfile(userId, {
      tenantId: dto.tenantId,
      rangeStart: dto.rangeStart,
      rangeEnd: dto.rangeEnd,
      offDaysLimit: dto.offDaysLimit,
    });

    const userConfig = await this.userConfigRepo.findOne({
      where: { tenantUserId: dto.subjectId },
    });
    const userHours = await this.userHoursRepo.find({
      where: { tenantUserId: dto.subjectId },
      order: { dayOfWeek: 'ASC', startTime: 'ASC' },
    });
    const userOffDays = await this.loadUserOffDays(dto);

    const hasUserHours = userHours.length > 0;
    const calendarSource: PlannerCalendarSource = hasUserHours
      ? 'user'
      : 'tenant_fallback';

    const busyWindows = await this.loadBusyWindows(userId, dto, [
      dto.subjectId,
    ]);

    return {
      tenantId: dto.tenantId,
      subjectType: 'user',
      subjectId: dto.subjectId,
      label: this.userLabel(tenantUser),
      timezone: userConfig?.timezone || tenantProfile.timezone,
      weekStartDay: userConfig?.weekStartDay || tenantProfile.weekStartDay,
      calendarSource,
      workingHours: hasUserHours
        ? this.mapWorkingHours(userHours)
        : tenantProfile.workingHours,
      offDays: this.mergeOffDays(userOffDays, tenantProfile.offDays),
      scheduleScenarioId: dto.scheduleScenarioId ?? null,
      rangeStart: dto.rangeStart ?? null,
      rangeEnd: dto.rangeEnd ?? null,
      busyWindows,
    };
  }

  private async getTeamSubjectProfile(
    userId: number,
    dto: PlannerSubjectProfileQueryDto,
  ): Promise<PlannerSubjectProfileView> {
    const team = await this.teamRepo.findOne({
      where: { tenantTeamId: dto.subjectId, tenantId: dto.tenantId },
    });
    if (!team) {
      throw new RpcException({
        statusCode: 404,
        message: 'Team not found',
      });
    }

    const tenantProfile = await this.getTenantProfile(userId, {
      tenantId: dto.tenantId,
      rangeStart: dto.rangeStart,
      rangeEnd: dto.rangeEnd,
      offDaysLimit: dto.offDaysLimit,
    });

    const memberships = await this.teamMemberRepo.find({
      where: { tenantTeamId: dto.subjectId },
    });
    const memberIds = memberships.map((m) => m.tenantUserId);
    const members =
      memberIds.length === 0
        ? []
        : await this.tenantUserRepo.find({
            where: { tenantUserId: In(memberIds), tenantId: dto.tenantId },
            relations: ['user'],
          });

    const busyWindows = await this.loadBusyWindows(userId, dto, memberIds);

    return {
      tenantId: dto.tenantId,
      subjectType: 'team',
      subjectId: dto.subjectId,
      label: team.name,
      timezone: tenantProfile.timezone,
      weekStartDay: tenantProfile.weekStartDay,
      calendarSource: 'team_member_rollup',
      workingHours: tenantProfile.workingHours,
      offDays: tenantProfile.offDays,
      scheduleScenarioId: dto.scheduleScenarioId ?? null,
      rangeStart: dto.rangeStart ?? null,
      rangeEnd: dto.rangeEnd ?? null,
      busyWindows,
      members: members.map((m) => ({
        tenantUserId: m.tenantUserId,
        label: this.userLabel(m),
      })),
    };
  }

  private async loadBusyWindows(
    userId: number,
    dto: PlannerSubjectProfileQueryDto,
    tenantUserIds: number[],
  ): Promise<PlannerBusyWindowView[]> {
    if (!dto.scheduleScenarioId || tenantUserIds.length === 0) {
      return [];
    }

    const plannedTasks = await this.planning.findPlannedTasks(userId, {
      tenantId: dto.tenantId,
      scheduleScenarioId: dto.scheduleScenarioId,
    });

    const rangeStart = dto.rangeStart
      ? new Date(`${dto.rangeStart}T00:00:00.000Z`)
      : null;
    const rangeEnd = dto.rangeEnd
      ? new Date(`${dto.rangeEnd}T23:59:59.999Z`)
      : null;

    const memberSet = new Set(tenantUserIds);
    const taskIds = new Set<number>();
    const windows: PlannerBusyWindowView[] = [];

    for (const planned of plannedTasks) {
      if (!planned.isPlanned || !planned.plannedStartUtc || !planned.plannedEndUtc) {
        continue;
      }
      if (rangeStart && planned.plannedEndUtc < rangeStart) continue;
      if (rangeEnd && planned.plannedStartUtc > rangeEnd) continue;

      const matched = (planned.shifts ?? []).some(
        (shift) =>
          shift.tenantUserId != null && memberSet.has(shift.tenantUserId),
      );
      if (!matched) continue;

      taskIds.add(planned.taskId);
      windows.push({
        taskId: planned.taskId,
        label: `Task ${planned.taskId}`,
        projectId: null,
        startUtc: planned.plannedStartUtc.toISOString(),
        endUtc: planned.plannedEndUtc.toISOString(),
      });
    }

    if (taskIds.size === 0) return windows;

    const tasks = await this.taskRepo.find({
      where: {
        taskId: In([...taskIds]),
        tenantId: dto.tenantId,
      },
    });
    const byId = new Map(tasks.map((t) => [t.taskId, t]));
    return windows.map((w) => {
      const task = byId.get(w.taskId);
      return {
        ...w,
        label: task?.name ?? w.label,
        projectId: task?.projectId ?? null,
      };
    });
  }

  private async loadTenantOffDays(
    dto: Pick<
      PlannerTenantProfileQueryDto,
      'tenantId' | 'rangeStart' | 'rangeEnd' | 'offDaysLimit'
    >,
  ): Promise<PlannerOffDayView[]> {
    const limit = dto.offDaysLimit ?? DEFAULT_OFF_DAYS_LIMIT;
    if (dto.rangeStart && dto.rangeEnd) {
      const rows = await this.tenantOffDaysRepo.find({
        where: {
          tenantId: dto.tenantId,
          offDate: Between(dto.rangeStart, dto.rangeEnd) as unknown as Date,
        },
        order: { offDate: 'ASC' },
        take: limit,
      });
      return rows.map((r) => this.mapOffDay(r.offDate, r.description));
    }

    const where: Record<string, unknown> = { tenantId: dto.tenantId };
    if (dto.rangeStart) {
      where.offDate = MoreThanOrEqual(dto.rangeStart);
    } else if (dto.rangeEnd) {
      where.offDate = LessThanOrEqual(dto.rangeEnd);
    }

    const rows = await this.tenantOffDaysRepo.find({
      where: where as never,
      order: { offDate: 'DESC' },
      take: limit,
    });
    return rows
      .map((r) => this.mapOffDay(r.offDate, r.description))
      .sort((a, b) => a.offDate.localeCompare(b.offDate));
  }

  private async loadUserOffDays(
    dto: PlannerSubjectProfileQueryDto,
  ): Promise<PlannerOffDayView[]> {
    const limit = dto.offDaysLimit ?? DEFAULT_OFF_DAYS_LIMIT;
    if (dto.rangeStart && dto.rangeEnd) {
      const rows = await this.userOffDaysRepo.find({
        where: {
          tenantUserId: dto.subjectId,
          offDate: Between(dto.rangeStart, dto.rangeEnd) as unknown as Date,
        },
        order: { offDate: 'ASC' },
        take: limit,
      });
      return rows.map((r) => this.mapOffDay(r.offDate, r.description));
    }

    const where: Record<string, unknown> = { tenantUserId: dto.subjectId };
    if (dto.rangeStart) {
      where.offDate = MoreThanOrEqual(dto.rangeStart);
    } else if (dto.rangeEnd) {
      where.offDate = LessThanOrEqual(dto.rangeEnd);
    }

    const rows = await this.userOffDaysRepo.find({
      where: where as never,
      order: { offDate: 'DESC' },
      take: limit,
    });
    return rows
      .map((r) => this.mapOffDay(r.offDate, r.description))
      .sort((a, b) => a.offDate.localeCompare(b.offDate));
  }

  private mapWorkingHours(
    rows: Array<{ dayOfWeek: string; startTime: string; endTime: string }>,
  ): PlannerWorkingHourSlotView[] {
    return rows.map((row) => ({
      dayOfWeek: row.dayOfWeek,
      startTime: String(row.startTime).slice(0, 5),
      endTime: String(row.endTime).slice(0, 5),
    }));
  }

  private mapOffDay(
    offDate: Date | string,
    description: string | null | undefined,
  ): PlannerOffDayView {
    const iso =
      typeof offDate === 'string'
        ? offDate.slice(0, 10)
        : offDate.toISOString().slice(0, 10);
    return {
      offDate: iso,
      description: description ?? null,
    };
  }

  private mergeOffDays(
    userDays: PlannerOffDayView[],
    tenantDays: PlannerOffDayView[],
  ): PlannerOffDayView[] {
    const byDate = new Map<string, PlannerOffDayView>();
    for (const day of tenantDays) byDate.set(day.offDate, day);
    for (const day of userDays) byDate.set(day.offDate, day);
    return [...byDate.values()].sort((a, b) =>
      a.offDate.localeCompare(b.offDate),
    );
  }

  private userLabel(tenantUser: TenantUsersEntity): string {
    const user = tenantUser.user as
      | { firstName?: string; lastName?: string; email?: string; displayName?: string }
      | undefined;
    if (!user) return `User ${tenantUser.tenantUserId}`;
    const fromNames = [user.firstName, user.lastName]
      .filter(Boolean)
      .join(' ')
      .trim();
    return (
      user.displayName?.trim() ||
      fromNames ||
      user.email ||
      `User ${tenantUser.tenantUserId}`
    );
  }

  private mapAllocations(
    planned: ScenarioPlannedTaskEntity | undefined,
  ): PlannerTaskAllocationView[] {
    if (!planned) return [];
    const out: PlannerTaskAllocationView[] = [];
    for (const shift of planned.shifts ?? []) {
      if (shift.tenantUserId != null) {
        out.push({
          kind: 'user',
          subjectId: shift.tenantUserId,
          startUtc: shift.plannedStartUtc.toISOString(),
          endUtc: shift.plannedEndUtc.toISOString(),
        });
      }
      if (shift.resourceId != null) {
        out.push({
          kind: 'equipment',
          subjectId: shift.resourceId,
          startUtc: shift.plannedStartUtc.toISOString(),
          endUtc: shift.plannedEndUtc.toISOString(),
        });
      }
    }
    for (const assignment of planned.assignments ?? []) {
      out.push({
        kind: 'equipment',
        subjectId: assignment.resourceId,
        startUtc: assignment.assignedStart.toISOString(),
        endUtc: assignment.assignedEnd.toISOString(),
      });
    }
    return out;
  }

  private buildTaskConflicts(
    planned: ScenarioPlannedTaskEntity | undefined,
  ): ConstraintConflict[] {
    const conflicts: ConstraintConflict[] = [];
    if (!planned) return conflicts;

    if (
      planned.isPlanned &&
      !(planned.shifts ?? []).some(
        (s) => s.tenantUserId != null || s.resourceId != null,
      ) &&
      !(planned.assignments ?? []).length
    ) {
      conflicts.push({
        code: ConstraintConflictCode.UNASSIGNED,
        severity: 'soft',
        message: 'Planned task has no assignee',
        details: { taskId: planned.taskId, placementKey: `task:${planned.taskId}` },
      });
    }

    return conflicts;
  }

  private resolveSchedulingStatus(
    planned: ScenarioPlannedTaskEntity | undefined,
  ): PlannerSchedulingStatus {
    if (!planned || !planned.isPlanned) return 'unplanned';
    if (!planned.plannedStartUtc || !planned.plannedEndUtc) return 'no_date';
    const hasAssignee =
      (planned.shifts ?? []).some(
        (s) => s.tenantUserId != null || s.resourceId != null,
      ) || (planned.assignments ?? []).length > 0;
    if (!hasAssignee) return 'unassigned';
    return 'planned';
  }

  private mapProcessRuns(
    raw: Array<Record<string, unknown>> | null | undefined,
    taskId: number,
  ): PlannerProcessRunView[] {
    if (!Array.isArray(raw)) return [];
    return raw
      .map((item) => {
        if (!item || typeof item !== 'object') return null;
        const runTaskId =
          item.taskId == null || item.taskId === ''
            ? null
            : Number(item.taskId);
        if (runTaskId !== taskId) return null;
        const action = String(item.action ?? '') as PlannerProcessRunAction;
        const status = item.status === 'warn' ? 'warn' : 'ok';
        return {
          id: String(item.id ?? ''),
          action,
          label: String(item.label ?? PROCESS_ACTION_LABELS[action] ?? action),
          taskId: runTaskId,
          projectId:
            item.projectId == null || item.projectId === ''
              ? null
              : Number(item.projectId),
          at: String(item.at ?? new Date(0).toISOString()),
          actorId:
            item.actorId == null || item.actorId === ''
              ? null
              : Number(item.actorId),
          status,
        } as PlannerProcessRunView;
      })
      .filter((row): row is PlannerProcessRunView => !!row && !!row.id)
      .reverse();
  }

  private async loadScenario(
    scheduleScenarioId: number,
    tenantId: number,
  ): Promise<ScheduleScenarioEntity> {
    const scenario = await this.scenarioRepo.findOne({
      where: { scheduleScenarioId, tenantId },
    });
    if (!scenario) {
      throw new RpcException(
        NO_RECORD_FOUND_MESSAGE.replaceAll(
          '{entity_name}',
          ScheduleScenarioEntity.name,
        ),
      );
    }
    return scenario;
  }
}

function roundHours(ms: number): number {
  return Math.round((ms / MS_PER_HOUR) * 100) / 100;
}
