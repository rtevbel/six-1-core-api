import { PlannerPartnerInviteService } from './planner-partner-invite.service';

describe('PlannerPartnerInviteService', () => {
  const companyTenant = {
    tenantId: 21,
    name: 'Partner Co',
    tenantIdentifier: 'partner-co',
    tenantType: { name: 'company' },
  };

  const liveGuest = {
    plannerGuestId: 7,
    name: 'Guest Jan',
    contactEmail: 'jan@example.com',
    discipline: 'HVAC',
  };

  function chainable(extra: Record<string, unknown> = {}) {
    const chain: any = {
      innerJoinAndSelect: jest.fn().mockReturnThis(),
      innerJoin: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      addOrderBy: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
      getMany: jest.fn().mockResolvedValue([]),
      getOne: jest.fn().mockResolvedValue({ tenantId: 21 }),
      ...extra,
    };
    return chain;
  }

  function buildService(opts?: {
    companyRows?: unknown[];
    guestRows?: unknown[];
    draftRows?: unknown[];
    partnerMissing?: boolean;
    tasks?: Array<{ taskId: number }>;
  }) {
    const companyChain = chainable({
      getMany: jest
        .fn()
        .mockResolvedValue(opts?.companyRows ?? [companyTenant]),
      getOne: jest
        .fn()
        .mockResolvedValue(
          opts?.partnerMissing ? null : { tenantId: 21 },
        ),
    });
    const guestChain = chainable({
      getMany: jest.fn().mockResolvedValue(opts?.guestRows ?? [liveGuest]),
    });
    const manageChain = chainable({
      getMany: jest.fn().mockResolvedValue(opts?.draftRows ?? []),
    });

    return new PlannerPartnerInviteService(
      { assertTenantAccess: jest.fn().mockResolvedValue({}) } as any,
      {
        query: jest.fn().mockResolvedValue(
          opts?.partnerMissing ? [] : [{ tenant_id: 21 }],
        ),
      } as any,
      {
        findOne: jest.fn().mockResolvedValue({
          projectId: 4,
          tenantId: 20,
        }),
      } as any,
      {
        find: jest.fn().mockResolvedValue([]),
      } as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {
        find: jest.fn().mockResolvedValue(opts?.tasks ?? [{ taskId: 10 }]),
      } as any,
      { createQueryBuilder: jest.fn().mockReturnValue(companyChain) } as any,
      { createQueryBuilder: jest.fn().mockReturnValue(guestChain) } as any,
      { createQueryBuilder: jest.fn().mockReturnValue(manageChain) } as any,
    );
  }

  it('rejects legacy pick mode without resourceIds', async () => {
    const service = buildService();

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

  it('rejects pick_tasks mode without taskIds', async () => {
    const service = buildService();

    await expect(
      service.inviteCompany(1, {
        tenantId: 20,
        partnerTenantId: 21,
        projectId: 4,
        shareMode: 'pick_tasks',
        taskIds: [],
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({
        errorCode: 'partner_pick_requires_tasks',
      }),
    });
  });

  it('rejects pick_tasks when taskIds are not on the project', async () => {
    const service = buildService({ tasks: [{ taskId: 10 }] });

    await expect(
      service.inviteCompany(1, {
        tenantId: 20,
        partnerTenantId: 21,
        projectId: 4,
        shareMode: 'pick_tasks',
        taskIds: [10, 99],
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({
        errorCode: 'partner_invalid_tasks',
      }),
    });
  });

  it('rejects asset share of human resources', async () => {
    const service = buildService();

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

  it('searches guests and onboarded companies with badges (no Kind)', async () => {
    const service = buildService();
    const result = await service.searchPartners(1, {
      tenantId: 20,
      q: 'a',
      page: 1,
      limit: 20,
    });
    expect(result.tenantId).toBe(20);
    expect(result.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          badge: 'guest',
          name: 'Guest Jan',
          plannerGuestId: 7,
          inviteSupported: false,
        }),
        expect.objectContaining({
          badge: 'company',
          name: 'Partner Co',
          partnerTenantId: 21,
          inviteSupported: true,
        }),
      ]),
    );
    expect(result.items.every((i) => i.badge === 'guest' || i.badge === 'company')).toBe(
      true,
    );
  });

  it('rejects invite when partner company is missing', async () => {
    const service = buildService({ partnerMissing: true });

    await expect(
      service.inviteCompany(1, {
        tenantId: 20,
        partnerTenantId: 999,
        projectId: 4,
        shareMode: 'share_all_project',
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({
        errorCode: 'partner_company_not_found',
      }),
    });
  });

  it('exposes partnerSearch catalog with badges only and pick_tasks mode', () => {
    const service = buildService();
    expect(service.catalog().partnerSearch).toMatchObject({
      pattern: 'v0.1_scheduler_planner_partner_search',
      badges: ['guest', 'company'],
      addPartnerIsGuestOnly: true,
    });
    expect(service.catalog().partnerCollaborate.shareModes).toEqual([
      'share_all_project',
      'pick_tasks',
    ]);
  });
});
