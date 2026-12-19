import { resolveRunnerViewerTenantUserId } from './process-runner-viewer-tenant-user.util';

describe('resolveRunnerViewerTenantUserId', () => {
  it('prefers membership over claimed tenantUserId', () => {
    expect(
      resolveRunnerViewerTenantUserId({
        authenticatedUserId: 30,
        claimedTenantUserId: 30,
        membershipTenantUserId: 20,
      }),
    ).toBe(20);
  });

  it('prefers membership when claimed is a different tenant_user id', () => {
    expect(
      resolveRunnerViewerTenantUserId({
        authenticatedUserId: 30,
        claimedTenantUserId: 99,
        membershipTenantUserId: 20,
      }),
    ).toBe(20);
  });

  it('returns claimed when membership is missing and claimed is not userId', () => {
    expect(
      resolveRunnerViewerTenantUserId({
        authenticatedUserId: 30,
        claimedTenantUserId: 99,
        membershipTenantUserId: null,
      }),
    ).toBe(99);
  });

  it('omits userId-as-tenantUserId fallback when membership is missing', () => {
    expect(
      resolveRunnerViewerTenantUserId({
        authenticatedUserId: 30,
        claimedTenantUserId: 30,
        membershipTenantUserId: undefined,
      }),
    ).toBeUndefined();
  });

  it('returns undefined when nothing usable is provided', () => {
    expect(
      resolveRunnerViewerTenantUserId({
        authenticatedUserId: 30,
      }),
    ).toBeUndefined();
  });
});
