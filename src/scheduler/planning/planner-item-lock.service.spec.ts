import { RpcException } from '@nestjs/microservices';
import { PlannerItemLockService } from './planner-item-lock.service';

describe('PlannerItemLockService', () => {
  const now = new Date('2026-12-10T12:00:00.000Z');

  function createService(overrides?: {
    lockFindOne?: jest.Mock;
    lockSave?: jest.Mock;
    lockDelete?: jest.Mock;
    lockRemove?: jest.Mock;
    lockFind?: jest.Mock;
    access?: jest.Mock;
  }) {
    const lockRepo = {
      findOne: overrides?.lockFindOne ?? jest.fn().mockResolvedValue(null),
      save: overrides?.lockSave ?? jest.fn(async (row) => ({ ...row, id: 1 })),
      delete: overrides?.lockDelete ?? jest.fn().mockResolvedValue(undefined),
      remove: overrides?.lockRemove ?? jest.fn().mockResolvedValue(undefined),
      find: overrides?.lockFind ?? jest.fn().mockResolvedValue([]),
      create: jest.fn((row) => ({ ...row })),
    };
    const scenarioRepo = {
      findOne: jest.fn().mockResolvedValue({ revision: 3 }),
    };
    const access = {
      assertAccess:
        overrides?.access ??
        jest.fn().mockResolvedValue({
          userId: 10,
          hostTenantId: 20,
          homeTenantId: 20,
          scenarioId: 5,
          collaboratorKind: 'host',
        }),
    };
    const config = {
      get: jest.fn().mockReturnValue(120),
    };
    const events = { emit: jest.fn() };

    const service = new PlannerItemLockService(
      config as any,
      access as any,
      events as any,
      lockRepo as any,
      scenarioRepo as any,
    );
    return { service, lockRepo, access, events };
  }

  beforeAll(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  it('acquires a free lock', async () => {
    const { service, lockRepo, events } = createService();
    const view = await service.acquire(10, {
      tenantId: 20,
      scenarioId: 5,
      plannedTaskId: 99,
      clientId: 'tab-a',
    });
    expect(view.holderUserId).toBe(10);
    expect(view.plannedTaskId).toBe(99);
    expect(lockRepo.save).toHaveBeenCalled();
    expect(events.emit).toHaveBeenCalled();
  });

  it('returns 409 lock_held when another user holds the lease', async () => {
    const expires = new Date(now.getTime() + 60_000);
    const { service } = createService({
      lockFindOne: jest.fn().mockResolvedValue({
        holderUserId: 11,
        expiresAt: expires,
        clientId: 'other',
        scheduleScenarioId: 5,
        plannedTaskId: 99,
        tenantId: 20,
        holderHomeTenantId: 20,
        acquiredAt: now,
      }),
    });

    try {
      await service.acquire(10, {
        tenantId: 20,
        scenarioId: 5,
        plannedTaskId: 99,
        clientId: 'tab-a',
      });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 409,
        errorCode: 'lock_held',
      });
    }
  });

  it('assertWritable throws 423 item_locked for other holder', async () => {
    const expires = new Date(now.getTime() + 60_000);
    const { service } = createService({
      lockFindOne: jest.fn().mockResolvedValue({
        holderUserId: 11,
        expiresAt: expires,
      }),
    });

    try {
      await service.assertWritable(10, 20, 5, 99);
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 423,
        errorCode: 'item_locked',
      });
    }
  });

  it('assertWritable allows holder', async () => {
    const expires = new Date(now.getTime() + 60_000);
    const { service } = createService({
      lockFindOne: jest.fn().mockResolvedValue({
        holderUserId: 10,
        expiresAt: expires,
      }),
    });
    await expect(service.assertWritable(10, 20, 5, 99)).resolves.toBeUndefined();
  });
});
