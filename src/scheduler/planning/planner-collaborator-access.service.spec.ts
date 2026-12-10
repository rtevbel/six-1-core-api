import { RpcException } from '@nestjs/microservices';
import { PlannerCollaboratorAccessService } from './planner-collaborator-access.service';

function buildService(overrides: {
  assertTenantAccess?: jest.Mock;
  hasPermissions?: jest.Mock;
  scenario?: unknown;
  requirement?: unknown;
  memberships?: unknown[];
  shares?: unknown[];
  taskShares?: unknown[];
  plannedTask?: unknown;
}) {
  const tenantUsers = {
    assertTenantAccess:
      overrides.assertTenantAccess ??
      jest.fn().mockRejectedValue(new Error('no host')),
  };
  const authorization = {
    hasPermissions:
      overrides.hasPermissions ?? jest.fn().mockResolvedValue(true),
  };
  const scenarioRepo = {
    findOne: jest.fn().mockResolvedValue(
      overrides.scenario === undefined
        ? { scheduleScenarioId: 5, tenantId: 20, schedulingRequirementId: 15 }
        : overrides.scenario,
    ),
  };
  const requirementRepo = {
    findOne: jest.fn().mockResolvedValue(
      overrides.requirement === undefined
        ? { schedulingRequirementId: 15, tenantId: 20, primaryProjectId: 4 }
        : overrides.requirement,
    ),
  };
  const sharedProjectRepo = {
    find: jest.fn().mockResolvedValue(overrides.shares ?? []),
  };
  const sharedTaskRepo = {
    find: jest.fn().mockResolvedValue(overrides.taskShares ?? []),
  };
  const tenantUserRepo = {
    find: jest.fn().mockResolvedValue(
      overrides.memberships ?? [
        { tenantUserId: 99, tenantId: 21, userId: 50 },
      ],
    ),
  };
  const plannedTaskRepo = {
    findOne: jest.fn().mockResolvedValue(
      overrides.plannedTask === undefined
        ? { scenarioPlannedTaskId: 40, scheduleScenarioId: 5, taskId: 9 }
        : overrides.plannedTask,
    ),
  };

  const service = new PlannerCollaboratorAccessService(
    tenantUsers as any,
    authorization as any,
    scenarioRepo as any,
    requirementRepo as any,
    sharedProjectRepo as any,
    sharedTaskRepo as any,
    tenantUserRepo as any,
    plannedTaskRepo as any,
  );

  return {
    service,
    tenantUsers,
    authorization,
    sharedProjectRepo,
    sharedTaskRepo,
  };
}

describe('PlannerCollaboratorAccessService', () => {
  it('returns host context when tenant access passes', async () => {
    const { service } = buildService({
      assertTenantAccess: jest.fn().mockResolvedValue(undefined),
    });

    const ctx = await service.assertAccess(10, 20, 5, { need: 'read' });
    expect(ctx).toEqual({
      userId: 10,
      hostTenantId: 20,
      homeTenantId: 20,
      scenarioId: 5,
      collaboratorKind: 'host',
    });
  });

  it('returns partner context when active project grant + role permission', async () => {
    const { service, authorization } = buildService({
      shares: [
        {
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'edit',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
      hasPermissions: jest.fn().mockResolvedValue(true),
    });

    const ctx = await service.assertAccess(50, 20, 5, { need: 'lock' });
    expect(ctx).toEqual({
      userId: 50,
      hostTenantId: 20,
      homeTenantId: 21,
      scenarioId: 5,
      collaboratorKind: 'partner',
    });
    expect(authorization.hasPermissions).toHaveBeenCalledWith(
      50,
      ['scheduler.collab.lock'],
      99,
    );
  });

  it('returns collaborator_forbidden when no host and no grant', async () => {
    const { service } = buildService({ shares: [] });

    try {
      await service.assertAccess(50, 20, 5);
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 403,
        errorCode: 'collaborator_forbidden',
      });
    }
  });

  it('returns partner_scope_exceeded when grant is view-only for lock need', async () => {
    const { service } = buildService({
      shares: [
        {
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'view',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
    });

    try {
      await service.assertAccess(50, 20, 5, { need: 'lock' });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 403,
        errorCode: 'partner_scope_exceeded',
      });
    }
  });

  it('denies partner lock_override', async () => {
    const { service } = buildService({
      shares: [
        {
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'manage',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
    });

    try {
      await service.assertAccess(50, 20, 5, { need: 'lock_override' });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 403,
        errorCode: 'collaborator_forbidden',
      });
    }
  });

  it('returns partner_scope_exceeded when pick-scoped task not granted', async () => {
    const { service } = buildService({
      shares: [
        {
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'edit',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
      taskShares: [
        {
          taskId: 99,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          sharingStatus: 'active',
        },
      ],
      plannedTask: {
        scenarioPlannedTaskId: 40,
        scheduleScenarioId: 5,
        taskId: 9,
      },
    });

    try {
      await service.assertAccess(50, 20, 5, {
        need: 'comment',
        plannedTaskId: 40,
      });
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 403,
        errorCode: 'partner_scope_exceeded',
      });
    }
  });

  it('returns 404 when scenario missing', async () => {
    const { service } = buildService({ scenario: null });

    try {
      await service.assertAccess(10, 20, 5);
      fail('expected RpcException');
    } catch (err) {
      expect(err).toBeInstanceOf(RpcException);
      expect((err as RpcException).getError()).toMatchObject({
        statusCode: 404,
        errorCode: 'scenario_not_found',
      });
    }
  });

  it('assertRequirementAccess admits partner via project grant', async () => {
    const { service } = buildService({
      shares: [
        {
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'view',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
    });

    const ctx = await service.assertRequirementAccess(50, 20, 15, {
      need: 'read',
    });
    expect(ctx).toEqual({
      userId: 50,
      hostTenantId: 20,
      homeTenantId: 21,
      scenarioId: 0,
      collaboratorKind: 'partner',
    });
  });

  it('listGrantedTaskIdsOrNull returns null when no task shares', async () => {
    const { service } = buildService({ taskShares: [] });
    await expect(service.listGrantedTaskIdsOrNull(20, 21)).resolves.toBeNull();
  });

  it('listGrantedTaskIdsOrNull returns task ids when pick-scoped', async () => {
    const { service } = buildService({
      taskShares: [
        {
          taskId: 9,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
    });
    await expect(service.listGrantedTaskIdsOrNull(20, 21)).resolves.toEqual([
      9,
    ]);
  });
});
