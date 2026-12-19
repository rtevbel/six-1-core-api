import { EntityManager } from 'typeorm';
import {
  ensureDefaultProjectTaskStatuses,
  materializeAfterDeferredProjectCreate,
  seedProcessControlledTasks,
} from './project-process-task-seed';

describe('project-process-task-seed', () => {
  const query = jest.fn();
  const em = { query } as unknown as EntityManager;

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('applies taskDefaults and skips seedTask:false / excluded / already-seeded steps', async () => {
    query
      .mockResolvedValueOnce([
        {
          step_instance_id: 1,
          name: 'Create project',
          status: 'ready',
          step_order: 1,
          step_extensions_json: { seedTask: false },
        },
        {
          step_instance_id: 2,
          name: 'Planning',
          status: 'pending',
          step_order: 2,
          step_extensions_json: { seedTask: false },
        },
        {
          step_instance_id: 3,
          name: 'Site survey',
          status: 'pending',
          step_order: 3,
          step_extensions_json: {
            taskDefaults: {
              priority: 'high',
              estimatedDuration: 8,
              statusControl: 'process',
            },
          },
        },
        {
          step_instance_id: 4,
          name: 'Already seeded',
          status: 'pending',
          step_order: 4,
          step_extensions_json: null,
        },
      ])
      .mockResolvedValueOnce([{ step_instance_id: 4 }])
      .mockResolvedValueOnce([
        { step_engine_state: 'pending', task_status_id: 1 },
      ])
      .mockResolvedValueOnce([{ step_instance_id: 3, tenant_user_id: 32 }])
      .mockResolvedValueOnce(undefined);

    await seedProcessControlledTasks({
      entityManager: em,
      projectId: 10,
      tenantId: 1,
      processInstanceId: 99,
      createdBy: 2,
      statusIdByName: { 'To Do': 1 },
      excludeStepInstanceIds: [1],
      respectSeedTaskFlag: true,
    });

    const insertCall = query.mock.calls.find((c) =>
      String(c[0]).includes('INSERT INTO tasks'),
    );
    expect(insertCall).toBeDefined();
    const params = insertCall?.[1] as unknown[];
    expect(params).toHaveLength(20);
    expect(params[3]).toBe('Site survey');
    expect(params[6]).toBe('high');
    expect(params[7]).toBe(8);
    expect(params[10]).toBe('process');
    expect(params[14]).toBe(32);
  });

  it('ensureDefaultProjectTaskStatuses reads project_task_status_id from existing rows', async () => {
    query.mockResolvedValueOnce([
      { name: 'To Do', project_task_status_id: 11 },
      { name: 'Ready', project_task_status_id: 12 },
      { name: 'In Progress', project_task_status_id: 13 },
      { name: 'Blocked', project_task_status_id: 14 },
      { name: 'Done', project_task_status_id: 15 },
    ]);

    const ids = await ensureDefaultProjectTaskStatuses(em, 10, 1, 2);

    expect(String(query.mock.calls[0][0])).toMatch(/project_task_status_id/);
    expect(String(query.mock.calls[0][0])).not.toMatch(
      /SELECT name, task_status_id/,
    );
    expect(ids).toEqual({
      'To Do': 11,
      Ready: 12,
      'In Progress': 13,
      Blocked: 14,
      Done: 15,
    });
  });

  it('materializeAfterDeferredProjectCreate rebinds subject then seeds with provided statuses', async () => {
    query.mockImplementation(async (sql: string) => {
      const normalized = sql.replace(/\s+/g, ' ');
      if (normalized.includes('UPDATE projects')) {
        return undefined;
      }
      if (normalized.includes('UPDATE process_instances')) {
        return undefined;
      }
      if (normalized.includes('INSERT IGNORE INTO project_step_status_mappings')) {
        return undefined;
      }
      if (
        normalized.includes('FROM process_instance_steps') &&
        normalized.includes('step_extensions_json')
      ) {
        return [
          {
            step_instance_id: 5,
            name: 'Job A',
            status: 'pending',
            step_order: 2,
            step_extensions_json: null,
          },
        ];
      }
      if (
        normalized.includes('FROM tasks') &&
        normalized.includes('step_instance_id IS NOT NULL')
      ) {
        return [];
      }
      if (normalized.includes('FROM project_step_status_mappings')) {
        return [{ step_engine_state: 'pending', task_status_id: 1 }];
      }
      if (normalized.includes('INSERT INTO tasks')) {
        return undefined;
      }
      return [];
    });

    await materializeAfterDeferredProjectCreate({
      entityManager: em,
      projectId: 77,
      tenantId: 1,
      processInstanceId: 88,
      createdBy: 2,
      excludeStepInstanceId: 4,
      statusIdByName: {
        'To Do': 1,
        Ready: 2,
        'In Progress': 3,
        Blocked: 4,
        Done: 5,
      },
    });

    const processInstanceUpdate = query.mock.calls.find((c) =>
      String(c[0]).includes('UPDATE process_instances'),
    );
    expect(processInstanceUpdate).toBeDefined();
    expect(String(processInstanceUpdate?.[0])).not.toMatch(/updated_at/);
    expect(processInstanceUpdate?.[1]).toEqual(
      expect.arrayContaining(['project', 77, 88]),
    );
    expect(
      query.mock.calls.some((c) => String(c[0]).includes('INSERT INTO tasks')),
    ).toBe(true);
  });
});
