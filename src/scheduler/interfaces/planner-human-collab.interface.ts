export type PlannerCollaboratorKind = 'host' | 'partner';

export interface PlannerCollaboratorContext {
  userId: number;
  hostTenantId: number;
  homeTenantId: number;
  scenarioId: number;
  collaboratorKind: PlannerCollaboratorKind;
}

export interface PlannerPresenceUserView {
  userId: number;
  homeTenantId: number;
  displayName?: string;
  clientId: string;
  focusedTaskId?: number | null;
  collaboratorKind: PlannerCollaboratorKind;
  updatedAt: string;
}

export interface PlannerPresenceListView {
  users: PlannerPresenceUserView[];
}

export interface PlannerLockView {
  scenarioId: number;
  plannedTaskId: number;
  holderUserId: number;
  holderHomeTenantId: number;
  holderDisplayName?: string;
  expiresAt: string;
  clientId: string;
  acquiredAt: string;
}

export interface PlannerLockListView {
  locks: PlannerLockView[];
}

export interface PlannerLockReleaseView {
  released: true;
}

export interface PlannerCommentView {
  id: number;
  scenarioId: number;
  plannedTaskId: number | null;
  authorUserId: number;
  authorHomeTenantId: number;
  authorDisplayName?: string;
  collaboratorKind?: PlannerCollaboratorKind;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface PlannerCommentListView {
  items: PlannerCommentView[];
  total: number;
  page: number;
  limit: number;
}

export interface PlannerCommentDeleteView {
  deleted: true;
}
