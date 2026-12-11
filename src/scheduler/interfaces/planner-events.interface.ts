export type PlannerNotifyEventType =
  | 'scheduler.scenario.updated'
  | 'scheduler.scenario.promoted'
  | 'scheduler.conflicts.changed'
  | 'scheduler.collab.presence'
  | 'scheduler.collab.lock'
  | 'scheduler.collab.comment'
  | 'scheduler.collab.takeover';

/** Optional hint for FE query invalidation; unknown values → refetch all scenario reads. */
export type PlannerNotifyCause =
  | 'task_upsert'
  | 'task_remove'
  | 'impact_apply'
  | 'manage_upsert'
  | 'manage_remove'
  | 'save'
  | 'definitive'
  | 'restore'
  | 'ui_prefs'
  | 'promote'
  | 'conflicts'
  | 'task_split'
  | 'task_merge'
  | 'dependency_set'
  | 'process_run';

/** Notify-only payload published to Redis for Gateway SSE. */
export interface PlannerNotifyPayload {
  type: PlannerNotifyEventType;
  tenantId: number;
  requirementId?: number;
  scenarioId: number | null;
  revision?: number | null;
  changedAt: string;
  actorId?: number | null;
  actorHomeTenantId?: number | null;
  count?: number;
  cause?: PlannerNotifyCause;
  /** Collab extras (presence / lock / comment / takeover) */
  plannedTaskId?: number | null;
  holderUserId?: number | null;
  holderHomeTenantId?: number | null;
  expiresAt?: string | null;
  action?: string;
  commentId?: number | null;
  users?: unknown[];
  requestId?: number | null;
  status?: string | null;
  requesterUserId?: number | null;
}
