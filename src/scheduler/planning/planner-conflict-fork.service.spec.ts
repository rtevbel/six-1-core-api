import { RpcException } from '@nestjs/microservices';
import { PlannerConflictForkService } from './planner-conflict-fork.service';

describe('PlannerConflictForkService', () => {
  function createService(overrides?: {
    collaboratorKind?: 'host' | 'partner';
    fork?: jest.Mock;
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
    const forkedEntity = {
      scheduleScenarioId: 88,
      schedulingRequirementId: 24,
      tenantId: 20,
      name: 'Conflict · Source',
      parentScenarioId: 5,
      status: 'draft',
      revision: 1,
      conflictOfScenarioId: null,
      conflictOfPlannedTaskId: null,
      conflictOpenedBy: null,
    };
    const scenarios = {
      fork:
        overrides?.fork ??
        jest.fn().mockResolvedValue({ ...forkedEntity }),
    };
    const scenarioRepo = {
      findOne: jest.fn().mockResolvedValue({
        scheduleScenarioId: 5,
        tenantId: 20,
        name: 'Source',
        schedulingRequirementId: 24,
      }),
      save: jest.fn(async (row) => row),
    };

    const service = new PlannerConflictForkService(
      access as any,
      scenarios as any,
      scenarioRepo as any,
    );
    return { service, scenarios, scenarioRepo, access };
  }

  it('forks a conflict draft and stamps metadata', async () => {
    const { service, scenarios, scenarioRepo } = createService();
    const view = await service.fork(10, {
      tenantId: 20,
      scenarioId: 5,
      plannedTaskId: 99,
    });

    expect(scenarios.fork).toHaveBeenCalledWith(10, {
      tenantId: 20,
      scheduleScenarioId: 5,
      name: 'Conflict · Source',
      activate: false,
    });
    expect(scenarioRepo.save).toHaveBeenCalledWith(
      expect.objectContaining({
        conflictOfScenarioId: 5,
        conflictOfPlannedTaskId: 99,
        conflictOpenedBy: 10,
      }),
    );
    expect(view.scheduleScenarioId).toBe(88);
    expect(view.conflictOfScenarioId).toBe(5);
    expect(view.conflictOfPlannedTaskId).toBe(99);
  });

  it('rejects partners (P7)', async () => {
    const { service } = createService({ collaboratorKind: 'partner' });
    try {
      await service.fork(50, {
        tenantId: 20,
        scenarioId: 5,
        plannedTaskId: 99,
      });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        errorCode: 'collaborator_forbidden',
      });
    }
  });
});
