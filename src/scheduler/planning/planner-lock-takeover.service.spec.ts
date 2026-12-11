import { RpcException } from '@nestjs/microservices';
import { PlannerLockTakeoverService } from './planner-lock-takeover.service';

describe('PlannerLockTakeoverService', () => {
  const now = new Date('2026-12-11T10:00:00.000Z');

  function createService(overrides?: {
    findActive?: jest.Mock;
    transferTo?: jest.Mock;
    hasPermissions?: jest.Mock;
    takeoverFindOne?: jest.Mock;
    takeoverSave?: jest.Mock;
    takeoverFind?: jest.Mock;
    collaboratorKind?: 'host' | 'partner';
  }) {
    const access = {
      assertAccess: jest.fn().mockResolvedValue({
        userId: 10,
        hostTenantId: 20,
        homeTenantId: 20,
        scenarioId: 5,
        collaboratorKind: overrides?.collaboratorKind ?? 'host',
      }),
    };
    const locks = {
      findActive:
        overrides?.findActive ??
        jest.fn().mockResolvedValue({
          holderUserId: 11,
          expiresAt: new Date(now.getTime() + 60_000),
        }),
      transferTo:
        overrides?.transferTo ??
        jest.fn().mockResolvedValue({
          holderUserId: 10,
          plannedTaskId: 99,
        }),
    };
    const authorization = {
      hasPermissions:
        overrides?.hasPermissions ?? jest.fn().mockResolvedValue(false),
    };
    const events = { emit: jest.fn() };
    const takeoverRepo = {
      findOne:
        overrides?.takeoverFindOne ?? jest.fn().mockResolvedValue(null),
      save:
        overrides?.takeoverSave ??
        jest.fn(async (row) => ({
          id: row.id ?? 7,
          createdAt: now,
          resolvedAt: row.resolvedAt ?? null,
          resolvedBy: row.resolvedBy ?? null,
          ...row,
        })),
      find: overrides?.takeoverFind ?? jest.fn().mockResolvedValue([]),
      create: jest.fn((row) => ({ ...row })),
    };

    const service = new PlannerLockTakeoverService(
      access as any,
      locks as any,
      authorization as any,
      events as any,
      takeoverRepo as any,
    );
    return { service, locks, authorization, events, takeoverRepo, access };
  }

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('creates a pending takeover request when another user holds the lock', async () => {
    const { service, events, takeoverRepo } = createService();
    const view = await service.request(10, {
      tenantId: 20,
      scenarioId: 5,
      plannedTaskId: 99,
      clientId: 'tab-a',
    });
    expect(view.status).toBe('pending');
    expect(view.holderUserId).toBe(11);
    expect(view.requesterUserId).toBe(10);
    expect(takeoverRepo.save).toHaveBeenCalled();
    expect(events.emit).toHaveBeenCalledWith(
      'scheduler.collab.takeover',
      expect.objectContaining({ action: 'request' }),
    );
  });

  it('rejects request when caller already holds the lock', async () => {
    const { service } = createService({
      findActive: jest.fn().mockResolvedValue({
        holderUserId: 10,
        expiresAt: new Date(now.getTime() + 60_000),
      }),
    });
    try {
      await service.request(10, {
        tenantId: 20,
        scenarioId: 5,
        plannedTaskId: 99,
        clientId: 'tab-a',
      });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        errorCode: 'takeover_own_lock',
      });
    }
  });

  it('allows holder to approve and transfers the lease', async () => {
    const pending = {
      id: 7,
      tenantId: 20,
      scheduleScenarioId: 5,
      plannedTaskId: 99,
      requesterUserId: 10,
      requesterHomeTenantId: 20,
      holderUserId: 11,
      status: 'pending',
      createdAt: now,
      resolvedAt: null,
      resolvedBy: null,
    };
    const { service, locks, events } = createService({
      takeoverFindOne: jest.fn().mockResolvedValue({ ...pending }),
      takeoverFind: jest.fn().mockResolvedValue([{ ...pending }]),
    });

    const view = await service.resolve(11, {
      tenantId: 20,
      scenarioId: 5,
      requestId: 7,
      decision: 'approve',
      clientId: 'tab-b',
    });

    expect(view.status).toBe('approved');
    expect(locks.transferTo).toHaveBeenCalledWith(
      20,
      5,
      99,
      10,
      20,
      'tab-b',
      11,
    );
    expect(events.emit).toHaveBeenCalledWith(
      'scheduler.collab.takeover',
      expect.objectContaining({ action: 'approve' }),
    );
  });

  it('denies resolve for non-holder without takeover_resolve', async () => {
    const { service } = createService({
      takeoverFindOne: jest.fn().mockResolvedValue({
        id: 7,
        tenantId: 20,
        scheduleScenarioId: 5,
        plannedTaskId: 99,
        requesterUserId: 10,
        requesterHomeTenantId: 20,
        holderUserId: 11,
        status: 'pending',
        createdAt: now,
        resolvedAt: null,
        resolvedBy: null,
      }),
      hasPermissions: jest.fn().mockResolvedValue(false),
    });

    try {
      await service.resolve(99, {
        tenantId: 20,
        scenarioId: 5,
        requestId: 7,
        decision: 'deny',
      });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        errorCode: 'takeover_forbidden',
      });
    }
  });

  it('allows manager with takeover_resolve to deny', async () => {
    const { service, events } = createService({
      takeoverFindOne: jest.fn().mockResolvedValue({
        id: 7,
        tenantId: 20,
        scheduleScenarioId: 5,
        plannedTaskId: 99,
        requesterUserId: 10,
        requesterHomeTenantId: 20,
        holderUserId: 11,
        status: 'pending',
        createdAt: now,
        resolvedAt: null,
        resolvedBy: null,
      }),
      hasPermissions: jest.fn().mockResolvedValue(true),
    });

    const view = await service.resolve(50, {
      tenantId: 20,
      scenarioId: 5,
      requestId: 7,
      decision: 'deny',
    });
    expect(view.status).toBe('denied');
    expect(events.emit).toHaveBeenCalledWith(
      'scheduler.collab.takeover',
      expect.objectContaining({ action: 'deny' }),
    );
  });
});
