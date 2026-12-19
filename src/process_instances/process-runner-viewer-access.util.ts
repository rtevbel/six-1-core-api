import type {
  ProcessRunnerStepAssignee,
  ProcessRunnerViewerAccess,
} from './interfaces/process-runner-payload.interface';

const CONTEXT_STATUSES = new Set(['completed', 'skipped']);

/**
 * Resolves viewer-relative step access for the DP Runner Shell.
 * Generic — does not special-case template or step names.
 */
export function resolveViewerAccess(params: {
  isVisible: boolean;
  canComplete: boolean;
  status: string;
  tenantUserId?: number | null;
  assignees: ProcessRunnerStepAssignee[];
}): ProcessRunnerViewerAccess {
  if (!params.isVisible) {
    return 'hidden';
  }

  const assigneeRestricted =
    params.assignees.length > 0 && params.tenantUserId != null;
  const isAssignee =
    !assigneeRestricted ||
    params.assignees.some(
      (assignee) => assignee.tenantUserId === params.tenantUserId,
    );

  if (params.canComplete && isAssignee) {
    return 'act';
  }

  if (CONTEXT_STATUSES.has(params.status)) {
    return 'context';
  }

  return 'hidden';
}
