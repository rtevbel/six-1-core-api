/**
 * Resolves the tenant_users id used for Shell viewerAccess / assignee checks.
 *
 * Gateway sometimes falls back to JWT `userId` when `tenantUserId` is omitted.
 * Prefer the membership row for (userId, process.tenantId) so assignee-gated
 * ready steps project as `act` instead of false-`hidden`.
 */
export function resolveRunnerViewerTenantUserId(params: {
  authenticatedUserId: number;
  claimedTenantUserId?: number | null;
  membershipTenantUserId?: number | null;
}): number | undefined {
  const membership = positiveInt(params.membershipTenantUserId);
  if (membership != null) {
    return membership;
  }

  const claimed = positiveInt(params.claimedTenantUserId);
  if (claimed == null) {
    return undefined;
  }

  // Reject userId-as-tenantUserId fallback when membership could not be resolved.
  if (claimed === params.authenticatedUserId) {
    return undefined;
  }

  return claimed;
}

function positiveInt(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    return undefined;
  }
  return value;
}
