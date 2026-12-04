import {
  PlannerPlanningPhase,
  PlannerProcessRunAction,
  ScenarioPlanningKind,
} from '../constants';
import { ConstraintConflict } from '../constraints/constraint.types';
import { PlannerSubjectType } from '../dto/planner-profile.dto';
import { PlannerConflictSummary } from './planner-mutate.interface';
import { PlannerProcessRunView } from './planner-phase-dock.interface';
import { PlannerSheetExtras } from './planner-sheet-extras.interface';

export interface PlannerWorkingHourSlotView {
  dayOfWeek: string;
  startTime: string;
  endTime: string;
}

export interface PlannerOffDayView {
  offDate: string;
  description: string | null;
}

export interface PlannerTenantProfileView {
  tenantId: number;
  timezone: string;
  weekStartDay: string;
  workingHours: PlannerWorkingHourSlotView[];
  offDays: PlannerOffDayView[];
}

export type PlannerCalendarSource =
  | 'user'
  | 'tenant_fallback'
  | 'team_member_rollup';

export interface PlannerBusyWindowView {
  taskId: number;
  label: string;
  projectId: number | null;
  startUtc: string;
  endUtc: string;
}

export interface PlannerSubjectMemberView {
  tenantUserId: number;
  label: string;
}

export interface PlannerSubjectProfileView {
  tenantId: number;
  subjectType: PlannerSubjectType;
  subjectId: number;
  label: string;
  timezone: string;
  weekStartDay: string;
  calendarSource: PlannerCalendarSource;
  workingHours: PlannerWorkingHourSlotView[];
  offDays: PlannerOffDayView[];
  scheduleScenarioId: number | null;
  rangeStart: string | null;
  rangeEnd: string | null;
  busyWindows: PlannerBusyWindowView[];
  /** Present when subjectType=team. */
  members?: PlannerSubjectMemberView[];
}

export type PlannerSchedulingStatus =
  | 'unplanned'
  | 'planned'
  | 'unassigned'
  | 'no_date';

export interface PlannerTaskAllocationView {
  kind: 'user' | 'equipment';
  subjectId: number;
  startUtc: string;
  endUtc: string;
}

export interface PlannerAvailableActionView {
  action: PlannerProcessRunAction;
  label: string;
}

export interface PlannerTaskDetailBasicView {
  taskId: number;
  name: string;
  description: string | null;
  projectId: number | null;
  projectName: string | null;
  startDateUtc: string | null;
  /** Planned duration in hours when window exists; else master effortHours. */
  workingHours: number | null;
  planningKind: ScenarioPlanningKind;
  deadlineUtc: string | null;
}

export interface PlannerTaskDetailPlanningStatusView {
  readyPct: number;
  planningPhase: PlannerPlanningPhase;
  plannedDurationHours: number | null;
  schedulingStatus: PlannerSchedulingStatus;
  isMilestone: boolean;
  isReady: boolean;
}

export interface PlannerTaskDetailSchedulingView {
  tenantUserId: number | null;
  resourceId: number | null;
  allocations: PlannerTaskAllocationView[];
  conflicts: ConstraintConflict[];
  conflictSummary: PlannerConflictSummary;
  sheetExtras: PlannerSheetExtras | null;
}

export interface PlannerTaskDetailActionsView {
  available: PlannerAvailableActionView[];
}

export interface PlannerTaskDetailActivityView {
  items: PlannerProcessRunView[];
}

/**
 * PL-08/09 — sectioned payload so FE can render collapsible Task Management.
 */
export interface PlannerTaskDetailView {
  tenantId: number;
  scheduleScenarioId: number;
  revision: number;
  taskId: number;
  sections: {
    basic: PlannerTaskDetailBasicView;
    planningStatus: PlannerTaskDetailPlanningStatusView;
    scheduling: PlannerTaskDetailSchedulingView;
    actions: PlannerTaskDetailActionsView;
    activityLog: PlannerTaskDetailActivityView;
  };
}
