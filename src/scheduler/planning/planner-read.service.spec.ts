import { RpcException } from '@nestjs/microservices';
import { PlannerReadService } from './planner-read.service';
import { ConstraintConflictCode } from '../constraints/constraint.codes';

describe('PlannerReadService', () => {
  const collaboratorAccess = {
    assertAccess: jest.fn().mockResolvedValue({
      collaboratorKind: 'host',
      homeTenantId: 20,
      hostTenantId: 20,
      scenarioId: 12,
    }),
    assertRequirementAccess: jest.fn().mockResolvedValue({
      collaboratorKind: 'host',
      homeTenantId: 20,
      hostTenantId: 20,
      scenarioId: 0,
    }),
    listGrantedTaskIdsOrNull: jest.fn().mockResolvedValue(null),
  };

  const requirement = {
    schedulingRequirementId: 5,
    tenantId: 20,
    status: 'open',
    activeScenarioId: 12,
    definitiveScenarioId: null,
    horizonStartUtc: new Date('2026-09-01T00:00:00.000Z'),
    horizonEndUtc: new Date('2026-09-30T23:59:59.000Z'),
    scopeType: 'project',
    primaryProjectId: 100,
  };

  function buildService(overrides: {
    plannedTasks?: unknown[];
    conflicts?: unknown[];
    tasks?: unknown[];
    projects?: unknown[];
    deps?: unknown[];
  } = {}) {
    const requirements = {
      findOneOrFail: jest.fn().mockResolvedValue(requirement),
      resolveScopedTaskIds: jest.fn().mockResolvedValue([501, 502]),
    };
    const scenarios = {
      findOneOrFail: jest.fn().mockResolvedValue({
        scheduleScenarioId: 12,
        revision: 3,
        status: 'draft',
      }),
    };
    const planning = {
      findPlannedTasksAuthorized: jest.fn().mockResolvedValue(
        overrides.plannedTasks ?? [
          {
            taskId: 501,
            isPlanned: true,
            isMilestone: false,
            planningKind: 'external',
            deadlineUtc: new Date('2026-09-15T12:00:00.000Z'),
            sheetExtras: {
              requiredSkills: ['electrical'],
              partnerRecordKeys: ['partner-1'],
              requiredMaterials: [],
              requiredEquipmentRecordKeys: [],
              assignedEquipmentRecordKeys: [],
              predecessors: [],
            },
            plannedStartUtc: new Date('2026-09-08T07:00:00.000Z'),
            plannedEndUtc: new Date('2026-09-08T15:00:00.000Z'),
            baselineStartUtc: null,
            shifts: [
              {
                sequenceNo: 1,
                tenantUserId: 7,
                resourceId: null,
                plannedStartUtc: new Date('2026-09-08T07:00:00.000Z'),
                plannedEndUtc: new Date('2026-09-08T15:00:00.000Z'),
              },
            ],
            assignments: [],
          },
          {
            taskId: 502,
            isPlanned: true,
            isMilestone: false,
            planningKind: 'task',
            deadlineUtc: null,
            sheetExtras: null,
            plannedStartUtc: new Date('2026-09-09T07:00:00.000Z'),
            plannedEndUtc: new Date('2026-09-09T15:00:00.000Z'),
            baselineStartUtc: new Date('2026-09-08T07:00:00.000Z'),
            shifts: [],
            assignments: [],
          },
        ],
      ),
    };
    const constraints = {
      findConflicts: jest.fn().mockResolvedValue(overrides.conflicts ?? []),
    };
    const events = { emit: jest.fn() };
    const taskRepo = {
      find: jest.fn().mockResolvedValue(
        overrides.tasks ?? [
          { taskId: 501, projectId: 100, name: 'Install cable', tenantId: 20 },
          { taskId: 502, projectId: 100, name: 'Pull cable', tenantId: 20 },
        ],
      ),
    };
    const projectRepo = {
      find: jest.fn().mockResolvedValue(
        overrides.projects ?? [{ projectId: 100, name: 'Site A' }],
      ),
    };
    const depRepo = {
      find: jest.fn().mockResolvedValue(
        overrides.deps ?? [
          {
            taskId: 502,
            dependsOnTaskId: 501,
            dependencyType: 'FS',
          },
        ],
      ),
    };

    const service = new PlannerReadService(
      requirements as any,
      scenarios as any,
      planning as any,
      constraints as any,
      collaboratorAccess as any,
      events as any,
      taskRepo as any,
      projectRepo as any,
      depRepo as any,
    );

    return {
      service,
      requirements,
      scenarios,
      planning,
      constraints,
      events,
      taskRepo,
      projectRepo,
      depRepo,
      collaboratorAccess,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    collaboratorAccess.assertAccess.mockResolvedValue({
      collaboratorKind: 'host',
      homeTenantId: 20,
      hostTenantId: 20,
      scenarioId: 12,
    });
    collaboratorAccess.assertRequirementAccess.mockResolvedValue({
      collaboratorKind: 'host',
      homeTenantId: 20,
      hostTenantId: 20,
      scenarioId: 0,
    });
    collaboratorAccess.listGrantedTaskIdsOrNull.mockResolvedValue(null);
  });

  it('returns dual-lane board DTO without entities', async () => {
    const { service, constraints } = buildService({
      conflicts: [
        {
          code: ConstraintConflictCode.USER_OVERLAP,
          severity: 'hard',
          message: 'overlap',
          details: { taskId: 501, placementKey: 'shift:501:1' },
        },
      ],
    });

    const board = await service.getBoard(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      scale: 'week',
      view: 'both',
    });

    expect(board.projects).toHaveLength(1);
    expect(board.projects[0].children.map((c) => c.taskId)).toEqual([
      501, 502,
    ]);
    expect(board.projects[0].children[0]).toEqual(
      expect.objectContaining({
        taskId: 501,
        planningPhase: 'plan',
        readyPct: 0,
      }),
    );
    expect(board.resourceLanes.some((l) => l.laneKey === 'user:7')).toBe(true);
    expect(board.bars).toHaveLength(2);
    const bar501 = board.bars.find((b) => b.taskId === 501);
    expect(bar501).toEqual(
      expect.objectContaining({
        planningKind: 'external',
        planningPhase: 'plan',
        readyPct: 0,
        deadlineUtc: '2026-09-15T12:00:00.000Z',
        sheetExtras: expect.objectContaining({
          requiredSkills: ['electrical'],
          partnerRecordKeys: ['partner-1'],
        }),
      }),
    );
    const bar502 = board.bars.find((b) => b.taskId === 502);
    expect(bar502).toEqual(
      expect.objectContaining({
        planningKind: 'task',
        planningPhase: 'plan',
        readyPct: 0,
        deadlineUtc: null,
        sheetExtras: null,
      }),
    );
    expect(board.deps).toEqual([
      {
        fromTaskId: 501,
        toTaskId: 502,
        dependencyType: 'FS',
        lagDays: 0,
      },
    ]);
    expect(board.revision).toBe(3);
    expect(board.conflictSummary.hard).toBe(1);
    expect(constraints.findConflicts).toHaveBeenCalledWith(
      expect.objectContaining({ useScenarioBusy: true }),
    );
    expect(board).not.toHaveProperty('requirement');
    expect(board).not.toHaveProperty('plannedTasks');
  });

  it('computes KPIs from planned overlay + conflicts', async () => {
    const { service } = buildService({
      conflicts: [
        {
          code: ConstraintConflictCode.USER_OVERLAP,
          severity: 'hard',
          message: 'overlap',
          details: { taskId: 501 },
        },
      ],
    });

    const kpis = await service.getKpis(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      rangeStart: '2026-09-01',
      rangeEnd: '2026-09-30',
    });

    expect(kpis.toScheduleCount).toBeGreaterThanOrEqual(1); // 502 unassigned
    // 501 overlap + 502 UNASSIGNED both count as attention; only the overlap is hard
    expect(kpis.needsAttentionCount).toBe(2);
    expect(kpis.blockersCount).toBe(1);
    expect(kpis.conflictCount).toBe(2);
    expect(kpis.criticalPathCount).toBe(2);
    expect(kpis.shiftedCount).toBe(1);
    expect(kpis.capacityPressure).toEqual(
      expect.objectContaining({
        periodUtil: expect.any(Number),
        peakUtil: expect.any(Number),
        overloadedResourceCount: expect.any(Number),
      }),
    );
  });

  it('uses scenario busy for conflicts and emits UNASSIGNED', async () => {
    const { service, constraints } = buildService({
      conflicts: [],
    });

    const result = await service.getConflicts(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
    });

    expect(constraints.findConflicts).toHaveBeenCalledWith(
      expect.objectContaining({
        useScenarioBusy: true,
        placements: expect.arrayContaining([
          expect.objectContaining({ key: 'shift:501:1', tenantUserId: 7 }),
        ]),
      }),
    );
    expect(
      result.conflicts.some((c) => c.code === ConstraintConflictCode.UNASSIGNED),
    ).toBe(true);
    expect(result.count).toBeGreaterThanOrEqual(1);
  });

  it('returns empty board/kpis when no scenario', async () => {
    const { service, requirements } = buildService();
    requirements.findOneOrFail.mockResolvedValue({
      ...requirement,
      activeScenarioId: null,
      definitiveScenarioId: null,
    });

    const board = await service.getBoard(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
    });
    const kpis = await service.getKpis(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
    });

    expect(board.projects).toEqual([]);
    expect(board.bars).toEqual([]);
    expect(kpis.needsAttentionCount).toBe(0);
    expect(kpis.toScheduleCount).toBe(0);
  });

  it('rejects collaborator access mismatch with 403 path', async () => {
    collaboratorAccess.assertAccess.mockRejectedValue(
      new RpcException({
        statusCode: 403,
        message: 'Not an authorized Planner collaborator for this scenario',
        errorCode: 'collaborator_forbidden',
      }),
    );
    const { service } = buildService();

    await expect(
      service.getBoard(1, {
        tenantId: 99,
        schedulingRequirementId: 5,
      }),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it('allows partner read-through and filters pick-scoped tasks', async () => {
    collaboratorAccess.assertAccess.mockResolvedValue({
      collaboratorKind: 'partner',
      homeTenantId: 21,
      hostTenantId: 20,
      scenarioId: 12,
    });
    collaboratorAccess.listGrantedTaskIdsOrNull.mockResolvedValue([501]);
    const { service } = buildService();

    const board = await service.getBoard(50, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
    });

    expect(board.bars.every((b) => b.taskId === 501)).toBe(true);
    expect(
      board.projects[0]?.children.every((c) => c.taskId === 501),
    ).toBe(true);
  });

  it('queue lists unplanned / unassigned / no_date with pagination', async () => {
    const { service } = buildService({
      plannedTasks: [
        {
          taskId: 501,
          isPlanned: false,
          isMilestone: false,
          plannedStartUtc: null,
          plannedEndUtc: null,
          shifts: [],
          assignments: [],
        },
        {
          taskId: 502,
          isPlanned: true,
          isMilestone: false,
          plannedStartUtc: new Date('2026-09-09T07:00:00.000Z'),
          plannedEndUtc: new Date('2026-09-09T15:00:00.000Z'),
          shifts: [],
          assignments: [],
        },
      ],
      tasks: [
        { taskId: 501, projectId: 100, name: 'Install cable', tenantId: 20 },
        { taskId: 502, projectId: 100, name: 'Pull cable', tenantId: 20 },
        {
          taskId: 503,
          projectId: 100,
          name: 'Missing from plan',
          tenantId: 20,
        },
      ],
    });

    const queue = await service.getQueue(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      page: 1,
      limit: 50,
    });

    expect(queue.revision).toBe(3);
    expect(queue.total).toBe(3);
    expect(queue.items.map((i) => i.reason).sort()).toEqual([
      'unassigned',
      'unplanned',
      'unplanned',
    ]);
    expect(queue.items.every((i) => typeof i.taskName === 'string')).toBe(true);
    expect(queue).not.toHaveProperty('plannedTasks');
  });

  it('queue filters by reason and returns empty page without throw', async () => {
    const { service } = buildService({
      plannedTasks: [
        {
          taskId: 501,
          isPlanned: true,
          isMilestone: false,
          plannedStartUtc: new Date('2026-09-08T07:00:00.000Z'),
          plannedEndUtc: new Date('2026-09-08T15:00:00.000Z'),
          shifts: [
            {
              sequenceNo: 1,
              tenantUserId: 7,
              resourceId: null,
              plannedStartUtc: new Date('2026-09-08T07:00:00.000Z'),
              plannedEndUtc: new Date('2026-09-08T15:00:00.000Z'),
            },
          ],
          assignments: [],
        },
      ],
      tasks: [
        { taskId: 501, projectId: 100, name: 'Install cable', tenantId: 20 },
      ],
    });

    const queue = await service.getQueue(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      reason: 'unplanned',
    });

    expect(queue.items).toEqual([]);
    expect(queue.total).toBe(0);
    expect(queue.totalPages).toBe(0);
  });

  it('queue empty when no scenario', async () => {
    const { service, requirements } = buildService();
    requirements.findOneOrFail.mockResolvedValue({
      ...requirement,
      activeScenarioId: null,
      definitiveScenarioId: null,
    });

    const queue = await service.getQueue(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
    });

    expect(queue.scheduleScenarioId).toBeNull();
    expect(queue.items).toEqual([]);
  });
});
