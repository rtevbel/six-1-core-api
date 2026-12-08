import { RpcException } from '@nestjs/microservices';
import { PlannerManageService } from './planner-manage.service';
import { ScheduleScenarioEntity } from '../entities/schedule_scenario.entity';
import { ScheduleScenarioManageRecordEntity } from '../entities/schedule_scenario_manage_record.entity';

describe('PlannerManageService', () => {
  const tenantUsers = {
    assertTenantAccess: jest.fn().mockResolvedValue({ tenantId: 20 }),
  };

  const requirement = {
    schedulingRequirementId: 5,
    tenantId: 20,
    status: 'open',
  };

  function buildService(overrides: {
    scenario?: Partial<ScheduleScenarioEntity> | null;
    rows?: ScheduleScenarioManageRecordEntity[];
    findOneRow?: ScheduleScenarioManageRecordEntity | null;
    childRow?: ScheduleScenarioManageRecordEntity | null;
    linkedRow?: ScheduleScenarioManageRecordEntity | null;
    teamRow?: ScheduleScenarioManageRecordEntity | null;
  } = {}) {
    const scenario: ScheduleScenarioEntity = {
      scheduleScenarioId: 12,
      schedulingRequirementId: 5,
      tenantId: 20,
      revision: 4,
      status: 'draft',
      name: 'Draft',
      ...(overrides.scenario ?? {}),
    } as ScheduleScenarioEntity;

    const scenarioRepo = {
      findOne: jest
        .fn()
        .mockResolvedValue(
          overrides.scenario === null ? null : scenario,
        ),
      save: jest.fn().mockImplementation(async (row) => row),
    };

    const manageRepo = {
      findAndCount: jest
        .fn()
        .mockResolvedValue([overrides.rows ?? [], overrides.rows?.length ?? 0]),
      find: jest.fn().mockResolvedValue(overrides.rows ?? []),
      findOne: jest.fn().mockResolvedValue(overrides.findOneRow ?? null),
      create: jest.fn((x) => x),
      save: jest.fn().mockImplementation(async (row) => ({
        ...row,
        scheduleScenarioManageRecordId:
          row.scheduleScenarioManageRecordId ?? 99,
        createdAt: new Date('2026-11-03T10:00:00.000Z'),
        updatedAt: new Date('2026-11-03T10:00:00.000Z'),
      })),
      remove: jest.fn().mockResolvedValue(undefined),
      createQueryBuilder: jest.fn(() => {
        const qb = {
          where: jest.fn().mockReturnThis(),
          andWhere: jest.fn().mockReturnThis(),
          getOne: jest
            .fn()
            .mockResolvedValue(
              overrides.linkedRow ?? overrides.teamRow ?? null,
            ),
        };
        return qb;
      }),
    };

    const requirements = {
      findOneOrFail: jest.fn().mockResolvedValue(requirement),
    };

    const dataSource = {
      transaction: jest.fn(async (fn: (m: unknown) => unknown) =>
        fn({
          getRepository: (entity: { name: string }) => {
            if (entity.name === 'ScheduleScenarioEntity') return scenarioRepo;
            if (entity.name === 'ScheduleScenarioManageRecordEntity') {
              return {
                ...manageRepo,
                findOne: jest.fn().mockImplementation(async (opts: any) => {
                  if (opts?.where?.parentRecordKey) {
                    return overrides.childRow ?? null;
                  }
                  // Explicit override (including null = not found) for create-with-client-key.
                  if ('findOneRow' in overrides) {
                    return overrides.findOneRow ?? null;
                  }
                  if (opts?.where?.recordKey && opts?.where?.category === 'project') {
                    return {
                      recordKey: opts.where.recordKey,
                      category: 'project',
                    } as ScheduleScenarioManageRecordEntity;
                  }
                  return opts?.where?.recordKey
                    ? ({
                        scheduleScenarioManageRecordId: 1,
                        tenantId: 20,
                        scheduleScenarioId: 12,
                        recordKey: opts.where.recordKey,
                        category: 'person',
                        name: 'Sara',
                        parentRecordKey: null,
                        linkedMasterId: null,
                        attrs: {},
                      } as ScheduleScenarioManageRecordEntity)
                    : null;
                }),
              };
            }
            return {};
          },
        }),
      ),
    };

    const events = { emit: jest.fn() };

    const guestRepo = {
      find: jest.fn().mockResolvedValue([]),
    };
    const projectRepo = { find: jest.fn().mockResolvedValue([]) };
    const resourceRepo = { find: jest.fn().mockResolvedValue([]) };
    const teamRepo = { find: jest.fn().mockResolvedValue([]) };
    const configObjectRepo = {
      createQueryBuilder: jest.fn(() => ({
        innerJoin: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(),
        andWhere: jest.fn().mockReturnThis(),
        getOne: jest.fn().mockResolvedValue(null),
      })),
    };
    const customInstanceRepo = { find: jest.fn().mockResolvedValue([]) };

    const service = new PlannerManageService(
      tenantUsers as any,
      requirements as any,
      dataSource as any,
      events as any,
      scenarioRepo as any,
      manageRepo as any,
      guestRepo as any,
      projectRepo as any,
      resourceRepo as any,
      teamRepo as any,
      configObjectRepo as any,
      customInstanceRepo as any,
    );

    return {
      service,
      scenarioRepo,
      manageRepo,
      guestRepo,
      projectRepo,
      resourceRepo,
      teamRepo,
      configObjectRepo,
      customInstanceRepo,
      requirements,
      tenantUsers,
      events,
    };
  }

  it('lists empty manage records successfully', async () => {
    const { service } = buildService({ rows: [] });
    const result = await service.list(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
    });
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
    expect(result.revision).toBe(4);
  });

  it('includeLive merges unlinked SoR projects alongside drafts', async () => {
    const draft = {
      scheduleScenarioManageRecordId: 1,
      tenantId: 20,
      scheduleScenarioId: 12,
      recordKey: 'draft-1',
      category: 'project',
      name: 'Draft Annex',
      parentRecordKey: null,
      linkedMasterId: null,
      attrs: {},
      createdAt: new Date('2026-12-01T00:00:00.000Z'),
      updatedAt: new Date('2026-12-01T00:00:00.000Z'),
    } as ScheduleScenarioManageRecordEntity;
    const linkedDraft = {
      ...draft,
      scheduleScenarioManageRecordId: 2,
      recordKey: 'draft-2',
      name: 'Linked copy',
      linkedMasterId: 9,
    } as ScheduleScenarioManageRecordEntity;

    const { service, projectRepo } = buildService({
      rows: [draft, linkedDraft],
    });
    projectRepo.find.mockResolvedValue([
      {
        projectId: 4,
        name: 'Harbor Rd heat pump',
        projectIdentifier: 'HR-HP',
        description: 'Live',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
      {
        projectId: 9,
        name: 'Already linked',
        projectIdentifier: 'LINK',
        description: null,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        updatedAt: new Date('2026-01-02T00:00:00.000Z'),
      },
    ]);

    const result = await service.list(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      category: 'project',
      includeLive: true,
      page: 1,
    });

    expect(result.items.map((i) => i.recordKey)).toEqual([
      'draft-1',
      'draft-2',
      'project-sor-4',
    ]);
    expect(
      result.items.find((i) => i.recordKey === 'project-sor-4'),
    ).toMatchObject({
      source: 'sor',
      linkedMasterId: 4,
      name: 'Harbor Rd heat pump',
      scheduleScenarioManageRecordId: null,
    });
    expect(result.total).toBe(3);
  });

  it('creates a person draft and bumps revision', async () => {
    const { service, events } = buildService();
    const result = await service.upsert(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      category: 'person',
      name: 'Sara',
      attrs: { hoursPerDay: 8, skills: ['electrical'] },
      expectedRevision: 4,
    });
    expect(result.revision).toBe(5);
    expect(result.item.category).toBe('person');
    expect(result.item.name).toBe('Sara');
    expect(result.item.recordKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(result.item.attrs).toMatchObject({
      hoursPerDay: 8,
      skills: ['electrical'],
    });
    expect(events.emit).toHaveBeenCalledWith(
      'scheduler.scenario.updated',
      expect.objectContaining({
        tenantId: 20,
        requirementId: 5,
        scheduleScenarioId: 12,
        revision: 5,
        cause: 'manage_upsert',
      }),
    );
  });

  it('creates when client supplies a new recordKey (Add-session upsert)', async () => {
    const { service } = buildService({ findOneRow: null });
    const clientKey = '2046543f-fdc9-4ba3-bd96-eca0e518d45a';
    const result = await service.upsert(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      recordKey: clientKey,
      category: 'project',
      name: 'W7 Bridge Project Upsert',
      attrs: { customer: 'Acme Bridge Customer' },
      expectedRevision: 4,
    });
    expect(result.revision).toBe(5);
    expect(result.item.recordKey).toBe(clientKey);
    expect(result.item.name).toBe('W7 Bridge Project Upsert');
    expect(result.item.attrs).toMatchObject({
      customer: 'Acme Bridge Customer',
    });
  });

  it('rejects stale expectedRevision with version_conflict', async () => {
    const { service } = buildService();
    await expect(
      service.upsert(1, {
        tenantId: 20,
        schedulingRequirementId: 5,
        scheduleScenarioId: 12,
        category: 'project',
        name: 'Site A',
        expectedRevision: 3,
      }),
    ).rejects.toBeInstanceOf(RpcException);
    try {
      await service.upsert(1, {
        tenantId: 20,
        schedulingRequirementId: 5,
        scheduleScenarioId: 12,
        category: 'project',
        name: 'Site A',
        expectedRevision: 3,
      });
    } catch (e) {
      expect((e as RpcException).getError()).toMatchObject({
        statusCode: 409,
        errorCode: 'version_conflict',
      });
    }
  });

  it('blocks delete when subprojects remain (referential_conflict)', async () => {
    const { service } = buildService({
      findOneRow: {
        scheduleScenarioManageRecordId: 1,
        tenantId: 20,
        scheduleScenarioId: 12,
        recordKey: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        category: 'project',
        name: 'Parent',
        parentRecordKey: null,
        linkedMasterId: null,
        attrs: {},
      } as ScheduleScenarioManageRecordEntity,
      childRow: {
        scheduleScenarioManageRecordId: 2,
        recordKey: 'aaaaaaaa-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        category: 'project',
        parentRecordKey: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
      } as ScheduleScenarioManageRecordEntity,
    });

    try {
      await service.remove(1, {
        tenantId: 20,
        schedulingRequirementId: 5,
        scheduleScenarioId: 12,
        recordKey: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        expectedRevision: 4,
      });
      fail('expected referential conflict');
    } catch (e) {
      expect((e as RpcException).getError()).toMatchObject({
        statusCode: 409,
        errorCode: 'referential_conflict',
      });
    }
  });

  it('forbids tenant mismatch via assertTenantAccess', async () => {
    const { service, tenantUsers } = buildService();
    tenantUsers.assertTenantAccess.mockRejectedValueOnce(
      new RpcException({
        statusCode: 403,
        message: 'Tenant scope mismatch',
      }),
    );
    await expect(
      service.list(1, {
        tenantId: 99,
        schedulingRequirementId: 5,
        scheduleScenarioId: 12,
      }),
    ).rejects.toMatchObject({
      error: expect.objectContaining({ statusCode: 403 }),
    });
  });

  it('returns scenario_draft catalog with process/object keys per category', async () => {
    const { service } = buildService();
    const result = await service.catalog(1, { tenantId: 20 });
    expect(result.bindingMode).toBe('scenario_draft');
    expect(result.runnerKind).toBe('scenario_draft');
    expect(result.tasksTab).toMatchObject({
      tabLabel: 'Tasks',
      upsertViaManage: false,
      openTaskSheet: false,
      hostInScheduleTaskModal: true,
      objectType: 'planner_task',
      createProcessKey: 'planner.task.create',
      editProcessKey: 'planner.task.edit',
      configObjectBindingMode: 'standalone',
      writesLiveMaster: false,
      directProjectCreate: {
        processKey: 'planner.manage.project',
        configObjectBindingMode: 'standalone',
      },
    });
    expect(result.categories).toHaveLength(6);
    const project = result.categories.find((c) => c.category === 'project');
    expect(project).toMatchObject({
      objectType: 'planner_manage_project',
      processKey: 'planner.manage.project',
      processTemplateName: 'Planner Manage — Project',
      templateSetKey: 'planner_manage',
      configObjectBindingMode: 'sor_bound',
      liveTarget: 'projects',
      writesLiveMaster: false,
      resolveInstanceWith: 'recordKey',
    });
    expect(project?.fields.some((f) => f.fieldKey === 'name')).toBe(true);
    expect(project?.crudPatterns.list).toBe(
      'v0.1_scheduler_planner_manage_list',
    );
  });

  it('returns schema for a category', async () => {
    const { service } = buildService();
    const result = await service.schema(1, {
      tenantId: 20,
      category: 'material',
    });
    expect(result).toMatchObject({
      category: 'material',
      objectType: 'planner_manage_material',
      processKey: 'planner.manage.material',
      processTemplateName: 'Planner Manage — Material',
      templateSetKey: 'planner_manage',
      bindingMode: 'scenario_draft',
      writesLiveMaster: false,
    });
    expect(result.fields.map((f) => f.fieldKey)).toEqual(
      expect.arrayContaining(['name', 'stock', 'reserved', 'projectRecordKey']),
    );
  });

  it('resolves a manage draft by recordKey into Runner values', async () => {
    const recordKey = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
    const { service } = buildService({
      findOneRow: {
        scheduleScenarioManageRecordId: 7,
        tenantId: 20,
        scheduleScenarioId: 12,
        recordKey,
        category: 'person',
        name: 'Sara',
        parentRecordKey: null,
        linkedMasterId: null,
        attrs: { hoursPerDay: 8, skills: ['hvac'], absent: false },
        createdAt: new Date('2026-11-03T10:00:00.000Z'),
        updatedAt: new Date('2026-11-03T10:00:00.000Z'),
      } as unknown as ScheduleScenarioManageRecordEntity,
    });
    const result = await service.resolve(1, {
      tenantId: 20,
      schedulingRequirementId: 5,
      scheduleScenarioId: 12,
      recordKey,
    });
    expect(result.runnerKind).toBe('scenario_draft');
    expect(result.item.name).toBe('Sara');
    expect(result.values).toMatchObject({
      name: 'Sara',
      hoursPerDay: 8,
      skills: ['hvac'],
      absent: false,
    });
  });
});
