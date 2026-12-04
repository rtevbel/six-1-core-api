import { RpcException } from '@nestjs/microservices';
import { PlannerProfileService } from './planner-profile.service';
import { ConstraintConflictCode } from '../constraints/constraint.codes';

describe('PlannerProfileService', () => {
  const tenantUsers = {
    assertTenantAccess: jest.fn().mockResolvedValue({ tenantId: 20 }),
  };

  function buildService() {
    const scenarioRepo = {
      findOne: jest.fn().mockResolvedValue({
        scheduleScenarioId: 12,
        revision: 4,
        tenantId: 20,
        processRuns: [
          {
            id: 'run-1',
            action: 'capacity_check',
            label: 'Capacity Check',
            taskId: 501,
            projectId: 100,
            at: '2026-12-01T10:00:00.000Z',
            actorId: 1,
            status: 'ok',
          },
          {
            id: 'run-2',
            action: 'material_check',
            label: 'Material Check',
            taskId: 999,
            projectId: 100,
            at: '2026-12-01T11:00:00.000Z',
            actorId: 1,
            status: 'ok',
          },
        ],
      }),
    };
    const planning = {
      findPlannedTasks: jest.fn().mockResolvedValue([
        {
          taskId: 501,
          isPlanned: true,
          isReady: false,
          readyPct: 20,
          planningPhase: 'plan',
          planningKind: 'task',
          isMilestone: false,
          deadlineUtc: new Date('2026-12-10T00:00:00.000Z'),
          plannedStartUtc: new Date('2026-12-08T08:00:00.000Z'),
          plannedEndUtc: new Date('2026-12-08T16:00:00.000Z'),
          sheetExtras: null,
          shifts: [
            {
              tenantUserId: 7,
              resourceId: null,
              plannedStartUtc: new Date('2026-12-08T08:00:00.000Z'),
              plannedEndUtc: new Date('2026-12-08T16:00:00.000Z'),
            },
          ],
          assignments: [],
        },
      ]),
    };

    const tenantConfigRepo = {
      findOne: jest.fn().mockResolvedValue({
        timezone: 'Europe/Amsterdam',
        weekStartDay: 'Monday',
      }),
    };
    const tenantHoursRepo = {
      find: jest.fn().mockResolvedValue([
        {
          dayOfWeek: 'monday',
          startTime: '08:00:00',
          endTime: '17:00:00',
        },
      ]),
    };
    const tenantOffDaysRepo = {
      find: jest.fn().mockResolvedValue([
        {
          offDate: new Date('2026-12-25T00:00:00.000Z'),
          description: 'Christmas',
        },
      ]),
    };
    const userConfigRepo = {
      findOne: jest.fn().mockResolvedValue({
        timezone: 'Europe/Amsterdam',
        weekStartDay: 'Monday',
      }),
    };
    const userHoursRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    const userOffDaysRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    const tenantUserRepo = {
      findOne: jest.fn().mockResolvedValue({
        tenantUserId: 7,
        tenantId: 20,
        user: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@ex.com' },
      }),
      find: jest.fn().mockResolvedValue([
        {
          tenantUserId: 7,
          tenantId: 20,
          user: { firstName: 'Ada', lastName: 'Lovelace' },
        },
      ]),
    };
    const teamRepo = {
      findOne: jest.fn().mockResolvedValue({
        tenantTeamId: 3,
        tenantId: 20,
        name: 'Install crew',
      }),
    };
    const teamMemberRepo = {
      find: jest.fn().mockResolvedValue([{ tenantUserId: 7 }]),
    };
    const taskRepo = {
      findOne: jest.fn().mockResolvedValue({
        taskId: 501,
        tenantId: 20,
        projectId: 100,
        name: 'Install cable',
        description: 'Pull and terminate',
        effortHours: 6,
        finishConstraintUtc: null,
      }),
      find: jest.fn().mockResolvedValue([
        {
          taskId: 501,
          projectId: 100,
          name: 'Install cable',
        },
      ]),
    };
    const projectRepo = {
      findOne: jest.fn().mockResolvedValue({
        projectId: 100,
        name: 'Harbor Rd',
        tenantId: 20,
      }),
    };

    const service = new PlannerProfileService(
      tenantUsers as any,
      planning as any,
      scenarioRepo as any,
      tenantConfigRepo as any,
      tenantHoursRepo as any,
      tenantOffDaysRepo as any,
      userConfigRepo as any,
      userHoursRepo as any,
      userOffDaysRepo as any,
      tenantUserRepo as any,
      teamRepo as any,
      teamMemberRepo as any,
      taskRepo as any,
      projectRepo as any,
    );

    return {
      service,
      scenarioRepo,
      planning,
      tenantConfigRepo,
      tenantHoursRepo,
      tenantOffDaysRepo,
      userHoursRepo,
      tenantUserRepo,
      teamRepo,
      taskRepo,
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    tenantUsers.assertTenantAccess.mockResolvedValue({ tenantId: 20 });
  });

  it('returns tenant scheduling profile without entities', async () => {
    const { service } = buildService();
    const profile = await service.getTenantProfile(1, {
      tenantId: 20,
      rangeStart: '2026-12-01',
      rangeEnd: '2026-12-31',
    });

    expect(profile).toEqual({
      tenantId: 20,
      timezone: 'Europe/Amsterdam',
      weekStartDay: 'Monday',
      workingHours: [
        { dayOfWeek: 'monday', startTime: '08:00', endTime: '17:00' },
      ],
      offDays: [{ offDate: '2026-12-25', description: 'Christmas' }],
    });
  });

  it('returns user subject profile with tenant calendar fallback', async () => {
    const { service, userHoursRepo } = buildService();
    userHoursRepo.find.mockResolvedValue([]);

    const profile = await service.getSubjectProfile(1, {
      tenantId: 20,
      subjectType: 'user',
      subjectId: 7,
      scheduleScenarioId: 12,
      rangeStart: '2026-12-01',
      rangeEnd: '2026-12-31',
    });

    expect(profile.subjectType).toBe('user');
    expect(profile.label).toBe('Ada Lovelace');
    expect(profile.calendarSource).toBe('tenant_fallback');
    expect(profile.busyWindows).toEqual([
      expect.objectContaining({
        taskId: 501,
        label: 'Install cable',
        projectId: 100,
      }),
    ]);
  });

  it('returns team subject profile with member rollup', async () => {
    const { service } = buildService();
    const profile = await service.getSubjectProfile(1, {
      tenantId: 20,
      subjectType: 'team',
      subjectId: 3,
      scheduleScenarioId: 12,
      rangeStart: '2026-12-01',
      rangeEnd: '2026-12-31',
    });

    expect(profile.subjectType).toBe('team');
    expect(profile.label).toBe('Install crew');
    expect(profile.calendarSource).toBe('team_member_rollup');
    expect(profile.members).toEqual([
      { tenantUserId: 7, label: 'Ada Lovelace' },
    ]);
    expect(profile.busyWindows[0].taskId).toBe(501);
  });

  it('returns sectioned task detail for integrated Task Management', async () => {
    const { service } = buildService();
    const detail = await service.getTaskDetail(1, {
      tenantId: 20,
      scheduleScenarioId: 12,
      taskId: 501,
    });

    expect(detail.revision).toBe(4);
    expect(detail.sections.basic).toEqual(
      expect.objectContaining({
        taskId: 501,
        name: 'Install cable',
        description: 'Pull and terminate',
        projectName: 'Harbor Rd',
        workingHours: 8,
        planningKind: 'task',
      }),
    );
    expect(detail.sections.planningStatus).toEqual(
      expect.objectContaining({
        readyPct: 20,
        planningPhase: 'plan',
        schedulingStatus: 'planned',
      }),
    );
    expect(detail.sections.scheduling.allocations).toEqual([
      expect.objectContaining({ kind: 'user', subjectId: 7 }),
    ]);
    expect(detail.sections.actions.available.map((a) => a.action)).toContain(
      'capacity_check',
    );
    expect(detail.sections.activityLog.items).toHaveLength(1);
    expect(detail.sections.activityLog.items[0].id).toBe('run-1');
  });

  it('marks unassigned planned task in scheduling section', async () => {
    const { service, planning } = buildService();
    planning.findPlannedTasks.mockResolvedValue([
      {
        taskId: 501,
        isPlanned: true,
        isReady: false,
        readyPct: 0,
        planningPhase: 'plan',
        planningKind: 'task',
        isMilestone: false,
        deadlineUtc: null,
        plannedStartUtc: new Date('2026-12-08T08:00:00.000Z'),
        plannedEndUtc: new Date('2026-12-08T16:00:00.000Z'),
        sheetExtras: null,
        shifts: [],
        assignments: [],
      },
    ]);

    const detail = await service.getTaskDetail(1, {
      tenantId: 20,
      scheduleScenarioId: 12,
      taskId: 501,
    });

    expect(detail.sections.planningStatus.schedulingStatus).toBe('unassigned');
    expect(detail.sections.scheduling.conflicts[0].code).toBe(
      ConstraintConflictCode.UNASSIGNED,
    );
  });

  it('forbids tenant mismatch via assertTenantAccess', async () => {
    const { service } = buildService();
    tenantUsers.assertTenantAccess.mockRejectedValue(
      new RpcException({ statusCode: 403, message: 'Tenant scope mismatch' }),
    );

    await expect(
      service.getTenantProfile(1, { tenantId: 99 }),
    ).rejects.toBeInstanceOf(RpcException);
  });

  it('returns 404 when task is missing', async () => {
    const { service, taskRepo } = buildService();
    taskRepo.findOne.mockResolvedValue(null);

    await expect(
      service.getTaskDetail(1, {
        tenantId: 20,
        scheduleScenarioId: 12,
        taskId: 404,
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({ statusCode: 404 }),
    });
  });
});
