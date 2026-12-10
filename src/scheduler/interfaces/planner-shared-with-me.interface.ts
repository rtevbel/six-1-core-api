import type { RuntimeV2ListPagination } from '../../common/runtime-v2-list-pagination';

export type PlannerSharedTaskInboxItem = {
  taskId: number;
  taskName: string | null;
  permissionLevel: 'view' | 'edit' | 'assign';
  sharingId: number;
};

export type PlannerSharedWithMeItem = {
  sharingId: number;
  hostTenantId: number;
  hostTenantName: string | null;
  partnerTenantId: number;
  projectId: number;
  projectName: string | null;
  permissionLevel: 'view' | 'edit' | 'manage';
  sharingStatus: 'active';
  validFrom: string;
  validUntil: string | null;
  /** Best-effort open requirement for this project on the host. */
  schedulingRequirementId: number | null;
  /** Prefer activeScenarioId, else definitiveScenarioId. */
  scheduleScenarioId: number | null;
  /** Pick-scoped task grants for this host→partner pair (empty = project-wide). */
  tasks: PlannerSharedTaskInboxItem[];
};

export type PlannerSharedWithMeResult = {
  items: PlannerSharedWithMeItem[];
  pagination: RuntimeV2ListPagination;
};
