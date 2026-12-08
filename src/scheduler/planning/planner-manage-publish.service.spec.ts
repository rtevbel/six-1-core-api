import { PlannerManagePublishService } from './planner-manage-publish.service';

describe('PlannerManagePublishService', () => {
  it('publishes guest partner into planner_guests and sets linkedMasterId', async () => {
    const draft = {
      scheduleScenarioManageRecordId: 1,
      tenantId: 20,
      scheduleScenarioId: 12,
      recordKey: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      category: 'partner' as const,
      name: 'Guest Co',
      parentRecordKey: null,
      linkedMasterId: null,
      attrs: {
        partnerKind: 'guest',
        contactEmail: 'g@example.com',
        discipline: 'steel',
        status: 'ready',
      },
    };

    const manageRepo = {
      find: jest.fn().mockResolvedValue([draft]),
      save: jest.fn(async (r) => r),
    };
    const guestRepo = {
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((x) => x),
      save: jest.fn(async (row) => ({ ...row, plannerGuestId: 501 })),
    };

    const dataSource = {
      transaction: jest.fn(async (fn: (m: any) => Promise<void>) =>
        fn({
          query: jest
            .fn()
            .mockResolvedValue([{ tenant_user_id: 1 }]),
          getRepository: (entity: { name: string }) => {
            if (entity.name === 'ScheduleScenarioManageRecordEntity') {
              return manageRepo;
            }
            if (entity.name === 'PlannerGuestEntity') return guestRepo;
            return {
              findOne: jest.fn(),
              create: jest.fn((x) => x),
              save: jest.fn(async (r) => r),
              createQueryBuilder: jest.fn(),
            };
          },
        }),
      ),
    };

    const service = new PlannerManagePublishService(
      manageRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      guestRepo as any,
      {} as any,
      {} as any,
      dataSource as any,
    );

    const result = await service.publishForPromote(
      12,
      20,
      9,
      1,
      new Date('2026-12-07T12:00:00.000Z'),
    );

    expect(result.committedCount).toBe(1);
    expect(result.byCategory[0]).toMatchObject({
      category: 'partner',
      created: 1,
      updated: 0,
    });
    expect(draft.linkedMasterId).toBe(501);
    expect(draft.attrs).toMatchObject({
      committedAt: '2026-12-07T12:00:00.000Z',
      committedRevision: 9,
    });
  });

  it('skips company partner SoR invent', async () => {
    const draft = {
      recordKey: 'bbbbbbbb-cccc-dddd-eeee-ffffffffffff',
      category: 'partner' as const,
      name: 'Acme Partner',
      linkedMasterId: null,
      attrs: { partnerKind: 'company', partnerTenantId: 44 },
    };
    const manageRepo = {
      find: jest.fn().mockResolvedValue([draft]),
      save: jest.fn(async (r) => r),
    };
    const dataSource = {
      transaction: jest.fn(async (fn: (m: any) => Promise<void>) =>
        fn({
          query: jest
            .fn()
            .mockResolvedValue([{ tenant_user_id: 1 }]),
          getRepository: () => manageRepo,
        }),
      ),
    };
    const service = new PlannerManagePublishService(
      manageRepo as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      {} as any,
      dataSource as any,
    );

    const result = await service.publishForPromote(12, 20, 1, 1);
    expect(result.byCategory[0].skipped).toBe(1);
    expect(draft.linkedMasterId).toBeNull();
    expect(draft.attrs).toMatchObject({ committedRevision: 1 });
  });
});
