export const MICROSERVICE_SCHEDULE_TASK_WINDOW_PATTERN = 'v0.1_schedule_task';
export const MICROSERVICE_SCHEDULE_TASk_WINDOW_PATTERN =
  'v0.1_scheduler_task_scheduleWindow';
export const MICROSERVICE_SCHEDULE_TASk_FROM_SHIFT_PATTERN =
  'v0.1_scheduler_task_scheduleFromShifts';
export const MICROSERVICE_PLAN_PROJECT_PATTERN = 'v0.1_scheduler_project_plan';
export const MICROSERVICE_COMMIT_PLAN_PATTERN = 'v0.1_scheduler_project_commit';
export const MICROSERVICE_FIND_ALL_SCHEDULES_PATTERN =
  'v0.1_scheduler_find_all';
export const MICROSERVICE_FIND_ONE_SCHEDULE_PATTERN = 'v0.1_scheduler_find_one';
export const MICROSERVICE_FIND_ALL_BY_TASK_PATTERN =
  'v0.1_scheduler_find_all_by_task';
export const MICROSERVICE_RESCHEDULE_PATTERN = 'v0.1_scheduler_reschedule';
export const MICROSERVICE_PAUSE_PATTERN = 'v0.1_scheduler_pause';
export const MICROSERVICE_RESUME_PATTERN = 'v0.1_scheduler_resume';
export const MICROSERVICE_CANCEL_PATTERN = 'v0.1_scheduler_cancel';
export const MICROSERVICE_VALIDATE_PLACEMENT_PATTERN =
  'v0.1_scheduler_constraints_validate';
export const MICROSERVICE_UTILIZATION_PATTERN =
  'v0.1_scheduler_planner_utilization';

/** Scheduling requirements */
export const MICROSERVICE_CREATE_SCHEDULING_REQUIREMENT_PATTERN =
  'v0.1_scheduler_requirement_create';
export const MICROSERVICE_UPDATE_SCHEDULING_REQUIREMENT_PATTERN =
  'v0.1_scheduler_requirement_update';
export const MICROSERVICE_FIND_ONE_SCHEDULING_REQUIREMENT_PATTERN =
  'v0.1_scheduler_requirement_find_one';
export const MICROSERVICE_FIND_ALL_SCHEDULING_REQUIREMENTS_PATTERN =
  'v0.1_scheduler_requirement_find_all';
export const MICROSERVICE_CLOSE_SCHEDULING_REQUIREMENT_PATTERN =
  'v0.1_scheduler_requirement_close';

/** Schedule scenarios */
export const MICROSERVICE_CREATE_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_create';
export const MICROSERVICE_UPDATE_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_update';
export const MICROSERVICE_SET_SCHEDULE_SCENARIO_STATUS_PATTERN =
  'v0.1_scheduler_scenario_set_status';
export const MICROSERVICE_FIND_ONE_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_find_one';
export const MICROSERVICE_FIND_ALL_SCHEDULE_SCENARIOS_PATTERN =
  'v0.1_scheduler_scenario_find_all';
export const MICROSERVICE_FORK_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_fork';
export const MICROSERVICE_COMPARE_SCHEDULE_SCENARIOS_PATTERN =
  'v0.1_scheduler_scenario_compare';
export const MICROSERVICE_PROMOTE_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_promote';
export const MICROSERVICE_MARK_SCHEDULE_SCENARIO_DEFINITIVE_PATTERN =
  'v0.1_scheduler_scenario_mark_definitive';
export const MICROSERVICE_SAVE_SCHEDULE_SCENARIO_PATTERN =
  'v0.1_scheduler_scenario_save';
export const MICROSERVICE_LIST_SCHEDULE_SCENARIO_VERSIONS_PATTERN =
  'v0.1_scheduler_scenario_versions_list';
export const MICROSERVICE_GET_SCHEDULE_SCENARIO_VERSION_PATTERN =
  'v0.1_scheduler_scenario_version_get';
export const MICROSERVICE_RESTORE_SCHEDULE_SCENARIO_VERSION_PATTERN =
  'v0.1_scheduler_scenario_version_restore';
export const MICROSERVICE_GET_SCHEDULE_SCENARIO_UI_PREFS_PATTERN =
  'v0.1_scheduler_scenario_ui_prefs_get';
export const MICROSERVICE_SET_SCHEDULE_SCENARIO_UI_PREFS_PATTERN =
  'v0.1_scheduler_scenario_ui_prefs_set';

/** Scenario planned items */
export const MICROSERVICE_UPSERT_SCENARIO_PLANNED_TASK_PATTERN =
  'v0.1_scheduler_scenario_planned_task_upsert';
export const MICROSERVICE_REMOVE_SCENARIO_PLANNED_TASK_PATTERN =
  'v0.1_scheduler_scenario_planned_task_remove';
export const MICROSERVICE_FIND_SCENARIO_PLANNED_TASKS_PATTERN =
  'v0.1_scheduler_scenario_planned_tasks_find';
export const MICROSERVICE_UPSERT_SCENARIO_ASSIGNMENT_PATTERN =
  'v0.1_scheduler_scenario_assignment_upsert';
export const MICROSERVICE_REMOVE_SCENARIO_ASSIGNMENT_PATTERN =
  'v0.1_scheduler_scenario_assignment_remove';

/** Planner read models */
export const MICROSERVICE_PLANNER_BOARD_PATTERN =
  'v0.1_scheduler_planner_board';
export const MICROSERVICE_PLANNER_KPIS_PATTERN =
  'v0.1_scheduler_planner_kpis';
export const MICROSERVICE_PLANNER_CONFLICTS_PATTERN =
  'v0.1_scheduler_planner_conflicts';
export const MICROSERVICE_PLANNER_QUEUE_PATTERN =
  'v0.1_scheduler_planner_queue';
/** A2.1 — partner own-Planner “Shared with me” inbox (partner home tenantId) */
export const MICROSERVICE_PLANNER_SHARED_WITH_ME_PATTERN =
  'v0.1_scheduler_planner_shared_with_me';

/** Planner mutate (task sheet + impact apply) */
export const MICROSERVICE_PLANNER_TASK_UPSERT_PATTERN =
  'v0.1_scheduler_planner_task_upsert';
export const MICROSERVICE_PLANNER_TASK_REMOVE_PATTERN =
  'v0.1_scheduler_planner_task_remove';
export const MICROSERVICE_PLANNER_ASSESS_PATTERN =
  'v0.1_scheduler_planner_assess';
export const MICROSERVICE_PLANNER_IMPACT_APPLY_PATTERN =
  'v0.1_scheduler_planner_impact_apply';
export const MICROSERVICE_CONSTRAINTS_SUGGEST_PATTERN =
  'v0.1_scheduler_constraints_suggest';

/** Planner Manage (Option A draft master) */
export const MICROSERVICE_PLANNER_MANAGE_LIST_PATTERN =
  'v0.1_scheduler_planner_manage_list';
export const MICROSERVICE_PLANNER_MANAGE_UPSERT_PATTERN =
  'v0.1_scheduler_planner_manage_upsert';
export const MICROSERVICE_PLANNER_MANAGE_REMOVE_PATTERN =
  'v0.1_scheduler_planner_manage_remove';
/** Phase 2 — process / Object Runner catalog + schema + resolve */
export const MICROSERVICE_PLANNER_MANAGE_CATALOG_PATTERN =
  'v0.1_scheduler_planner_manage_catalog';
export const MICROSERVICE_PLANNER_MANAGE_SCHEMA_PATTERN =
  'v0.1_scheduler_planner_manage_schema';
export const MICROSERVICE_PLANNER_MANAGE_RESOLVE_PATTERN =
  'v0.1_scheduler_planner_manage_resolve';
/** Manage → SoR publish — People union + guest grants */
export const MICROSERVICE_PLANNER_PEOPLE_LIST_PATTERN =
  'v0.1_scheduler_planner_people_list';
export const MICROSERVICE_PLANNER_ASSIGNEES_LIST_PATTERN =
  'v0.1_scheduler_planner_assignees_list';
export const MICROSERVICE_PLANNER_GUEST_LIST_PATTERN =
  'v0.1_scheduler_planner_guest_list';
export const MICROSERVICE_PLANNER_GUEST_GRANT_UPSERT_PATTERN =
  'v0.1_scheduler_planner_guest_grant_upsert';
export const MICROSERVICE_PLANNER_GUEST_GRANT_LIST_PATTERN =
  'v0.1_scheduler_planner_guest_grant_list';
export const MICROSERVICE_PLANNER_COLLAB_CATALOG_PATTERN =
  'v0.1_scheduler_planner_collab_catalog';
/**
 * Manage Partners — unified search: guest partners + onboarded SIX-1 companies.
 * Results use badge (guest|company); no Kind dropdown.
 */
export const MICROSERVICE_PLANNER_PARTNER_SEARCH_PATTERN =
  'v0.1_scheduler_planner_partner_search';
/** @deprecated Use PARTNER_SEARCH — kept alias during GW cutover */
export const MICROSERVICE_PLANNER_PARTNER_COMPANY_SEARCH_PATTERN =
  MICROSERVICE_PLANNER_PARTNER_SEARCH_PATTERN;
export const MICROSERVICE_PLANNER_PARTNER_COMPANY_INVITE_PATTERN =
  'v0.1_scheduler_planner_partner_company_invite';
export const MICROSERVICE_PLANNER_ASSET_SHARE_PATTERN =
  'v0.1_scheduler_planner_asset_share';
export const MICROSERVICE_PLANNER_GUEST_INVITE_CREATE_PATTERN =
  'v0.1_scheduler_planner_guest_invite_create';
export const MICROSERVICE_PLANNER_GUEST_PORTAL_SESSION_PATTERN =
  'v0.1_scheduler_planner_guest_portal_session';
export const MICROSERVICE_PLANNER_GUEST_PORTAL_ASSIGNED_PATTERN =
  'v0.1_scheduler_planner_guest_portal_assigned';
export const MICROSERVICE_PLANNER_GUEST_PORTAL_TASK_UPDATE_PATTERN =
  'v0.1_scheduler_planner_guest_portal_task_update';

/** Week 11 — drawer / phase dock / selection */
export const MICROSERVICE_PLANNER_TASK_SPLIT_PATTERN =
  'v0.1_scheduler_planner_task_split';
export const MICROSERVICE_PLANNER_TASK_MERGE_PATTERN =
  'v0.1_scheduler_planner_task_merge';
export const MICROSERVICE_PLANNER_DEPENDENCY_SET_PATTERN =
  'v0.1_scheduler_planner_dependency_set';
export const MICROSERVICE_PLANNER_PHASE_DOCK_PATTERN =
  'v0.1_scheduler_planner_phase_dock';
export const MICROSERVICE_PLANNER_DOCK_TEMPLATE_APPLY_PATTERN =
  'v0.1_scheduler_planner_dock_template_apply';
export const MICROSERVICE_PLANNER_PROCESS_RUNS_LIST_PATTERN =
  'v0.1_scheduler_planner_process_runs_list';
export const MICROSERVICE_PLANNER_PROCESS_RUN_APPEND_PATTERN =
  'v0.1_scheduler_planner_process_run_append';

/** Phase 2 — human collab presence / locks / comments */
export const MICROSERVICE_PLANNER_COLLAB_PRESENCE_HEARTBEAT_PATTERN =
  'v0.1_scheduler_planner_collab_presence_heartbeat';
export const MICROSERVICE_PLANNER_COLLAB_PRESENCE_LIST_PATTERN =
  'v0.1_scheduler_planner_collab_presence_list';
export const MICROSERVICE_PLANNER_COLLAB_LOCK_ACQUIRE_PATTERN =
  'v0.1_scheduler_planner_collab_lock_acquire';
export const MICROSERVICE_PLANNER_COLLAB_LOCK_RELEASE_PATTERN =
  'v0.1_scheduler_planner_collab_lock_release';
export const MICROSERVICE_PLANNER_COLLAB_LOCK_HEARTBEAT_PATTERN =
  'v0.1_scheduler_planner_collab_lock_heartbeat';
export const MICROSERVICE_PLANNER_COLLAB_LOCK_LIST_PATTERN =
  'v0.1_scheduler_planner_collab_lock_list';
export const MICROSERVICE_PLANNER_COLLAB_COMMENT_LIST_PATTERN =
  'v0.1_scheduler_planner_collab_comment_list';
export const MICROSERVICE_PLANNER_COLLAB_COMMENT_CREATE_PATTERN =
  'v0.1_scheduler_planner_collab_comment_create';
export const MICROSERVICE_PLANNER_COLLAB_COMMENT_DELETE_PATTERN =
  'v0.1_scheduler_planner_collab_comment_delete';

/** Phase 2 Slice C — Mode B takeover + Mode C conflict fork */
export const MICROSERVICE_PLANNER_COLLAB_TAKEOVER_REQUEST_PATTERN =
  'v0.1_scheduler_planner_collab_takeover_request';
export const MICROSERVICE_PLANNER_COLLAB_TAKEOVER_RESOLVE_PATTERN =
  'v0.1_scheduler_planner_collab_takeover_resolve';
export const MICROSERVICE_PLANNER_COLLAB_TAKEOVER_LIST_PATTERN =
  'v0.1_scheduler_planner_collab_takeover_list';
export const MICROSERVICE_PLANNER_COLLAB_CONFLICT_FORK_PATTERN =
  'v0.1_scheduler_planner_collab_conflict_fork';

/** Dec 2026 — in-Planner profile previews + integrated task detail (PL-06/07/08) */
export const MICROSERVICE_PLANNER_TENANT_PROFILE_PATTERN =
  'v0.1_scheduler_planner_tenant_profile';
export const MICROSERVICE_PLANNER_SUBJECT_PROFILE_PATTERN =
  'v0.1_scheduler_planner_subject_profile';
export const MICROSERVICE_PLANNER_TASK_DETAIL_PATTERN =
  'v0.1_scheduler_planner_task_detail';

/** Planning lifecycle phase (overlay / phase dock) */
export type PlannerPlanningPhase =
  | 'pre'
  | 'plan'
  | 'logistics'
  | 'execute'
  | 'close';

export const PLANNER_PLANNING_PHASES: PlannerPlanningPhase[] = [
  'pre',
  'plan',
  'logistics',
  'execute',
  'close',
];

export const PLANNER_PHASE_LABELS: Record<PlannerPlanningPhase, string> = {
  pre: 'Pre-planning',
  plan: 'Planning',
  logistics: 'Logistics',
  execute: 'Execution',
  close: 'Closure',
};

export type PlannerProcessRunAction =
  | 'start_planning'
  | 'material_check'
  | 'equipment_check'
  | 'capacity_check'
  | 'dispatch_start';

export const PLANNER_PROCESS_RUN_ACTIONS: PlannerProcessRunAction[] = [
  'start_planning',
  'material_check',
  'equipment_check',
  'capacity_check',
  'dispatch_start',
];

export type SchedulingRequirementScopeType = 'project' | 'board';
export type SchedulingRequirementStatus = 'open' | 'locked' | 'closed';
export type ScheduleScenarioStatus =
  | 'draft'
  | 'active'
  | 'archived'
  | 'definitive';

/** Planner task planning type (overlay / sheet) — UAT v0.5 */
export type ScenarioPlanningKind = 'task' | 'external' | 'milestone';

/** Manage planning categories (scenario draft master — Option A) */
export type ManageRecordCategory =
  | 'project'
  | 'person'
  | 'team'
  | 'partner'
  | 'equipment'
  | 'material';

export const MANAGE_RECORD_CATEGORIES: ManageRecordCategory[] = [
  'project',
  'person',
  'team',
  'partner',
  'equipment',
  'material',
];
export type SchedulingRequirementMemberType = 'project' | 'task';
export type ScheduleScenarioEventKind =
  | 'created'
  | 'forked'
  | 'updated'
  | 'status_changed'
  | 'item_moved'
  | 'compared'
  | 'promoted'
  | 'archived'
  | 'conflict_checked';

/** Domain event names for Redis / SSE notify consumers */
export const SCHEDULER_DOMAIN_EVENT_SCENARIO_UPDATED =
  'scheduler.scenario.updated';
export const SCHEDULER_DOMAIN_EVENT_SCENARIO_PROMOTED =
  'scheduler.scenario.promoted';
export const SCHEDULER_DOMAIN_EVENT_CONFLICTS_CHANGED =
  'scheduler.conflicts.changed';
export const SCHEDULER_DOMAIN_EVENT_COLLAB_PRESENCE =
  'scheduler.collab.presence';
export const SCHEDULER_DOMAIN_EVENT_COLLAB_LOCK = 'scheduler.collab.lock';
export const SCHEDULER_DOMAIN_EVENT_COLLAB_COMMENT = 'scheduler.collab.comment';
export const SCHEDULER_DOMAIN_EVENT_COLLAB_TAKEOVER =
  'scheduler.collab.takeover';
export const SCHEDULER_DOMAIN_EVENT_REQUIREMENT_UPDATED =
  'scheduler.requirement.updated';

/** Redis pub/sub channel prefix — full key `planner:tenant:{tenantId}:events` */
export const PLANNER_EVENTS_REDIS_CHANNEL_PREFIX = 'planner:tenant:';
export const PLANNER_EVENTS_REDIS_CHANNEL_SUFFIX = ':events';

export const PLANNING_LENS_IDS = [
  'project-wbs',
  'manufacturing',
  'batch-production',
  'process-industry',
] as const;
export type PlanningLensId = (typeof PLANNING_LENS_IDS)[number];

// Resource patterns
export const MICROSERVICE_CREATE_RESOURCE_PATTERN = 'v0.1_resource_create';
export const MICROSERVICE_FIND_ALL_RESOURCES_PATTERN = 'v0.1_resource_find_all';
export const MICROSERVICE_FIND_ONE_RESOURCE_PATTERN = 'v0.1_resource_find_one';
export const MICROSERVICE_UPDATE_RESOURCE_PATTERN = 'v0.1_resource_update';
export const MICROSERVICE_REMOVE_RESOURCE_PATTERN = 'v0.1_resource_remove';

// Resource availability patterns
export const MICROSERVICE_CREATE_RESOURCE_AVAILABILITY_PATTERN =
  'v0.1_resource_availability_create';
export const MICROSERVICE_FIND_ALL_RESOURCE_AVAILABILITY_PATTERN =
  'v0.1_resource_availability_find_all';
export const MICROSERVICE_FIND_ONE_RESOURCE_AVAILABILITY_PATTERN =
  'v0.1_resource_availability_find_one';
export const MICROSERVICE_UPDATE_RESOURCE_AVAILABILITY_PATTERN =
  'v0.1_resource_availability_update';
export const MICROSERVICE_REMOVE_RESOURCE_AVAILABILITY_PATTERN =
  'v0.1_resource_availability_remove';

// Resource blackout patterns
export const MICROSERVICE_CREATE_RESOURCE_BLACKOUT_PATTERN =
  'v0.1_resource_blackout_create';
export const MICROSERVICE_FIND_ALL_RESOURCE_BLACKOUT_PATTERN =
  'v0.1_resource_blackout_find_all';
export const MICROSERVICE_FIND_ONE_RESOURCE_BLACKOUT_PATTERN =
  'v0.1_resource_blackout_find_one';
export const MICROSERVICE_UPDATE_RESOURCE_BLACKOUT_PATTERN =
  'v0.1_resource_blackout_update';
export const MICROSERVICE_REMOVE_RESOURCE_BLACKOUT_PATTERN =
  'v0.1_resource_blackout_remove';

// Resource Assignment patterns
export const MICROSERVICE_CREATE_RESOURCE_ASSIGNMENT_PATTERN =
  'v0.1_resource_assignment_create';
export const MICROSERVICE_FIND_ALL_RESOURCE_ASSIGNMENTS_PATTERN =
  'v0.1_resource_assignment_find_all';
export const MICROSERVICE_FIND_ONE_RESOURCE_ASSIGNMENT_PATTERN =
  'v0.1_resource_assignment_find_one';
export const MICROSERVICE_UPDATE_RESOURCE_ASSIGNMENT_PATTERN =
  'v0.1_resource_assignment_update';
export const MICROSERVICE_REMOVE_RESOURCE_ASSIGNMENT_PATTERN =
  'v0.1_resource_assignment_remove';

export const MESSAGE_BROKER_SCHEDULE_TASK_WINDOW_CLIENT_TOKEN =
  'schedule_task_service_token';

/**
 * Represents the days of the week.
 */
export type Weekday =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

/**
 * Represents a time interval with a start and end time.
 * The time format is 'HH:mm:ss'.
 */
export type TimeInterval = { start: string; end: string };

/**
 * Constant identifier for the calendar provider service.
 */
export const CALENDAR_PROVIDER = 'CALENDAR_PROVIDER';

/**
 * Constant identifier for the task context provider service.
 */
export const TASK_CONTEXT_PROVIDER = 'TASK_CONTEXT_PROVIDER';

export type BlockReason = 'none' | 'calendar' | 'dependency';
export type ScheduledTaskStatus =
  | 'scheduled'
  | 'queued'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled'
  | 'paused'
  | 'expired';
