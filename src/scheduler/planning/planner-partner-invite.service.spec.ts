import { PlannerPartnerInviteService } from './planner-partner-invite.service';

describe('PlannerPartnerInviteService', () => {
  it('rejects pick mode without resourceIds', async () => {
    const service = new PlannerPartnerInviteService(
      { assertTenantAccess: jest.fn().mockResolvedValue({}) } as any,
      {} as any,
      {
        findOne: jest.fn().mockResolvedValue({
          projectId: 4,
          tenantId: 20,
        }),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.inviteCompany(1, {
        tenantId: 20,
        partnerTenantId: 21,
        projectId: 4,
        shareMode: 'pick',
        resourceIds: [],
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({
        errorCode: 'partner_pick_requires_resources',
      }),
    });
  });

  it('rejects asset share of human resources', async () => {
    const service = new PlannerPartnerInviteService(
      { assertTenantAccess: jest.fn().mockResolvedValue({}) } as any,
      {} as any,
      {} as any,
      {
        find: jest.fn().mockResolvedValue([]),
      } as any,
      {} as any,
      {} as any,
      {} as any,
    );

    await expect(
      service.shareAssets(1, {
        tenantId: 20,
        partnerTenantId: 21,
        resourceIds: [9],
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({
        errorCode: 'asset_share_humans_forbidden',
      }),
    });
  });
});
