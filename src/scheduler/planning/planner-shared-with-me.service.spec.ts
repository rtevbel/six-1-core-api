import { PlannerSharedWithMeService } from './planner-shared-with-me.service';

describe('PlannerSharedWithMeService', () => {
  const tenantUsers = {
    assertTenantAccess: jest.fn().mockResolvedValue({ tenantId: 21 }),
  };

  function buildService(overrides: {
    shares?: unknown[];
    taskShares?: unknown[];
    projects?: unknown[];
    hosts?: unknown[];
    requirements?: unknown[];
    tasks?: unknown[];
  } = {}) {
    const sharedProjectRepo = {
      find: jest.fn().mockResolvedValue(overrides.shares ?? []),
    };
    const sharedTaskRepo = {
      find: jest.fn().mockResolvedValue(overrides.taskShares ?? []),
    };
    const projectRepo = {
      find: jest.fn().mockResolvedValue(overrides.projects ?? []),
    };
    const taskRepo = {
      find: jest.fn().mockResolvedValue(overrides.tasks ?? []),
    };
    const tenantRepo = {
      find: jest.fn().mockResolvedValue(overrides.hosts ?? []),
    };
    const requirementRepo = {
      find: jest.fn().mockResolvedValue(overrides.requirements ?? []),
    };

    const service = new PlannerSharedWithMeService(
      tenantUsers as any,
      sharedProjectRepo as any,
      sharedTaskRepo as any,
      projectRepo as any,
      taskRepo as any,
      tenantRepo as any,
      requirementRepo as any,
    );

    return { service, sharedProjectRepo, tenantUsers };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    tenantUsers.assertTenantAccess.mockResolvedValue({ tenantId: 21 });
  });

  it('returns empty inbox when no active shares', async () => {
    const { service } = buildService({ shares: [] });
    const result = await service.listSharedWithMe(50, { tenantId: 21 });
    expect(result.items).toEqual([]);
    expect(result.pagination.total).toBe(0);
    expect(tenantUsers.assertTenantAccess).toHaveBeenCalledWith(50, 21);
  });

  it('enriches shared project with host plan pointers', async () => {
    const { service } = buildService({
      shares: [
        {
          sharingId: 1,
          projectId: 4,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'edit',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
      projects: [{ projectId: 4, name: 'Site A' }],
      hosts: [{ tenantId: 20, name: 'Host Co' }],
      requirements: [
        {
          schedulingRequirementId: 15,
          tenantId: 20,
          primaryProjectId: 4,
          status: 'open',
          activeScenarioId: 36,
          definitiveScenarioId: null,
          updatedAt: new Date('2026-01-01'),
        },
      ],
      taskShares: [
        {
          sharingId: 7,
          taskId: 9,
          sharedByTenantId: 20,
          sharedWithTenantId: 21,
          permissionLevel: 'edit',
          sharingStatus: 'active',
          validFrom: new Date('2020-01-01'),
          validUntil: null,
        },
      ],
      tasks: [{ taskId: 9, name: 'Cable pull', projectId: 4 }],
    });

    const result = await service.listSharedWithMe(50, {
      tenantId: 21,
      page: 1,
      limit: 20,
    });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual(
      expect.objectContaining({
        sharingId: 1,
        hostTenantId: 20,
        hostTenantName: 'Host Co',
        partnerTenantId: 21,
        projectId: 4,
        projectName: 'Site A',
        permissionLevel: 'edit',
        schedulingRequirementId: 15,
        scheduleScenarioId: 36,
        tasks: [
          expect.objectContaining({
            taskId: 9,
            taskName: 'Cable pull',
            permissionLevel: 'edit',
          }),
        ],
      }),
    );
  });
});
