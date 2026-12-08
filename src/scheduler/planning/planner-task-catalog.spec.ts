import { buildPlannerTaskProcessCatalog } from './planner-task-catalog';

describe('planner-task-catalog', () => {
  it('exposes create/edit process keys on standalone planner_task', () => {
    const entry = buildPlannerTaskProcessCatalog();
    expect(entry).toMatchObject({
      tabLabel: 'Tasks',
      upsertViaManage: false,
      openTaskSheet: false,
      hostInScheduleTaskModal: true,
      objectType: 'planner_task',
      templateSetKey: 'planner_task',
      configObjectBindingMode: 'standalone',
      bindingMode: 'scenario_draft',
      runnerKind: 'scenario_draft',
      createProcessKey: 'planner.task.create',
      editProcessKey: 'planner.task.edit',
      createProcessTemplateName: 'Planner Task — Create',
      editProcessTemplateName: 'Planner Task — Edit',
      writesLiveMaster: false,
    });
    expect(entry.fields.some((f) => f.fieldKey === 'taskName' && f.required)).toBe(
      true,
    );
    expect(
      entry.fields.some(
        (f) =>
          f.fieldKey === 'projectId' &&
          f.dataType === 'lookup' &&
          f.lookupSelect?.dataRef === 'planner.requirement.projects',
      ),
    ).toBe(true);
    expect(entry.interimCrudPatterns.upsert).toBe(
      'v0.1_scheduler_planner_task_upsert',
    );
    expect(entry.directProjectCreate).toMatchObject({
      processKey: 'planner.manage.project',
      objectType: 'planner_manage_project',
      configObjectBindingMode: 'standalone',
    });
  });
});
