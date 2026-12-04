import {
  PlannerManageFieldDescriptor,
  PlannerTaskProcessCatalogEntry,
} from '../interfaces/planner-manage.interface';
import {
  PLANNER_TASK_CREATE_PROCESS_KEY,
  PLANNER_TASK_CREATE_TEMPLATE_NAME,
  PLANNER_TASK_EDIT_PROCESS_KEY,
  PLANNER_TASK_EDIT_TEMPLATE_NAME,
  PLANNER_TASK_OBJECT_TYPE,
  PLANNER_TASK_TEMPLATE_SET_KEY,
} from '../seed/planner-task-process-pack.seed';
import { PLANNER_MANAGE_PACK } from '../seed/planner-manage-process-pack.seed';
import { getPlannerTaskFields } from './planner-task-fields';

/** Interim planner mutate patterns until Runner persists via scenario-draft adapter. */
export const PLANNER_TASK_INTERIM_CRUD_PATTERNS = {
  upsert: 'v0.1_scheduler_planner_task_upsert',
  remove: 'v0.1_scheduler_planner_task_remove',
  assess: 'v0.1_scheduler_planner_assess',
} as const;

const PROJECT_PACK = PLANNER_MANAGE_PACK.find((p) => p.category === 'project')!;

/**
 * Catalog entry for Schedule task / Edit task + direct Project create (§J).
 * Object Designer binding is standalone; runtime storage is scenario_draft.
 */
export function buildPlannerTaskProcessCatalog(): PlannerTaskProcessCatalogEntry {
  return {
    tabLabel: 'Tasks',
    upsertViaManage: false,
    /** Interim: FE may still open hardcoded sheet until Runner host lands. */
    openTaskSheet: true,
    hostInScheduleTaskModal: true,
    objectType: PLANNER_TASK_OBJECT_TYPE,
    templateSetKey: PLANNER_TASK_TEMPLATE_SET_KEY,
    configObjectBindingMode: 'standalone',
    bindingMode: 'scenario_draft',
    runnerKind: 'scenario_draft',
    createProcessKey: PLANNER_TASK_CREATE_PROCESS_KEY,
    editProcessKey: PLANNER_TASK_EDIT_PROCESS_KEY,
    createProcessTemplateName: PLANNER_TASK_CREATE_TEMPLATE_NAME,
    editProcessTemplateName: PLANNER_TASK_EDIT_TEMPLATE_NAME,
    fields: getPlannerTaskFields() as PlannerManageFieldDescriptor[],
    interimCrudPatterns: { ...PLANNER_TASK_INTERIM_CRUD_PATTERNS },
    writesLiveMaster: false,
    /** Direct +Project / Manage Projects reuse the Manage project process. */
    directProjectCreate: {
      processKey: PROJECT_PACK.processKey,
      processTemplateName: PROJECT_PACK.processTemplateName,
      objectType: PROJECT_PACK.objectType,
      configObjectBindingMode: 'standalone',
      templateSetKey: 'planner_manage',
    },
  };
}
