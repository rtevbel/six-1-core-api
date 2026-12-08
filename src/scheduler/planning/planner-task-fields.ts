import {
  PlannerFieldLookupSelect,
  PlannerManageFieldDescriptor,
} from '../interfaces/planner-manage.interface';

/**
 * UAT Schedule task / Edit task field schema for Object Runner
 * (`planner_task` standalone object). Paths align with
 * `PlannerTaskUpsertDto` / sheet extras.
 *
 * Lookup `dataRef` tokens are the FE/GW contract for option hydration
 * (planner-scoped lists — not bare text/uuid inputs).
 */
function field(
  fieldKey: string,
  label: string,
  dataType: PlannerManageFieldDescriptor['dataType'],
  opts: {
    required?: boolean;
    maxLength?: number;
    enumValues?: string[];
    enumLabels?: Record<string, string>;
    lookupSelect?: PlannerFieldLookupSelect;
    jsonItemSchema?: Record<string, unknown>;
    path?: string;
  } = {},
): PlannerManageFieldDescriptor {
  return {
    fieldKey,
    label,
    dataType,
    required: opts.required ?? false,
    maxLength: opts.maxLength,
    enumValues: opts.enumValues,
    enumLabels: opts.enumLabels,
    lookupSelect: opts.lookupSelect,
    jsonItemSchema: opts.jsonItemSchema,
    path: opts.path ?? fieldKey,
  };
}

const PHASE_VALUES = ['pre', 'plan', 'logistics', 'execute', 'close'] as const;
const PHASE_LABELS: Record<(typeof PHASE_VALUES)[number], string> = {
  pre: 'Pre-planning',
  plan: 'Planning',
  logistics: 'Logistics',
  execute: 'Execution',
  close: 'Closure',
};

const PLANNING_STATUS_VALUES = ['scheduled', 'work_queue'] as const;
const PLANNING_STATUS_LABELS: Record<
  (typeof PLANNING_STATUS_VALUES)[number],
  string
> = {
  scheduled: 'Scheduled',
  work_queue: 'Work queue',
};

const PLANNING_KIND_VALUES = ['task', 'external', 'milestone'] as const;
const PLANNING_KIND_LABELS: Record<
  (typeof PLANNING_KIND_VALUES)[number],
  string
> = {
  task: 'Task — own people',
  external: 'Work block — external partner',
  milestone: 'Milestone',
};

/** Canonical form fields for New Task / Edit Task (UAT §I + §J). */
export const PLANNER_TASK_FIELDS: PlannerManageFieldDescriptor[] = [
  field('taskName', 'Task', 'string', { required: true, maxLength: 255 }),
  field('projectId', 'Project', 'lookup', {
    required: true,
    path: 'projectId',
    lookupSelect: {
      dataRef: 'planner.requirement.projects',
      valueKey: 'projectId',
      labelKey: 'name',
      searchable: true,
    },
  }),
  field('planningPhase', 'Phase', 'enum', {
    enumValues: [...PHASE_VALUES],
    enumLabels: { ...PHASE_LABELS },
  }),
  field('tenantUserId', 'Person or team', 'lookup', {
    path: 'tenantUserId',
    lookupSelect: {
      dataRef: 'planner.assignees',
      valueKey: 'assigneeKey',
      labelKey: 'label',
      searchable: true,
    },
  }),
  field('planningStatus', 'Planning status', 'enum', {
    enumValues: [...PLANNING_STATUS_VALUES],
    enumLabels: { ...PLANNING_STATUS_LABELS },
    /** FE maps scheduled→isPlanned true, work_queue→isPlanned false. */
    path: 'isPlanned',
  }),
  field('plannedStartUtc', 'Start date', 'datetime', { required: true }),
  field('startHour', 'Start hour', 'number'),
  field('timelineHoursPerDay', 'Timeline hours per day', 'number'),
  field('durationDays', 'Duration in days', 'number'),
  field('totalWorkHours', 'Total work hours', 'number'),
  field('readyPct', 'Progress (%)', 'integer'),
  field('notes', 'Notes', 'text_long', { maxLength: 4000 }),
  field('planningKind', 'Planning type', 'enum', {
    enumValues: [...PLANNING_KIND_VALUES],
    enumLabels: { ...PLANNING_KIND_LABELS },
  }),
  field('deadlineUtc', 'Deadline', 'datetime'),
  field('requiredSkills', 'Required skills', 'string_array', {
    path: 'sheetExtras.requiredSkills',
  }),
  field('partnerRecordKeys', 'Responsible partners', 'multi_lookup', {
    path: 'sheetExtras.partnerRecordKeys',
    lookupSelect: {
      dataRef: 'planner.manage.partners',
      valueKey: 'recordKey',
      labelKey: 'name',
      multi: true,
      searchable: true,
    },
  }),
  field(
    'assignedEquipmentRecordKeys',
    'Assigned equipment',
    'multi_lookup',
    {
      path: 'sheetExtras.assignedEquipmentRecordKeys',
      lookupSelect: {
        dataRef: 'planner.manage.equipment',
        valueKey: 'recordKey',
        labelKey: 'name',
        multi: true,
        searchable: true,
      },
    },
  ),
  field('requiredMaterials', 'Required material', 'structured_json', {
    path: 'sheetExtras.requiredMaterials',
    jsonItemSchema: {
      type: 'object',
      required: ['recordKey', 'qty'],
      properties: {
        recordKey: { type: 'string', maxLength: 64 },
        qty: { type: 'number', minimum: 0 },
      },
    },
  }),
  field('predecessors', 'Predecessors', 'structured_json', {
    path: 'sheetExtras.predecessors',
    jsonItemSchema: {
      type: 'object',
      required: ['dependsOnTaskId', 'dependencyType'],
      properties: {
        dependsOnTaskId: { type: 'integer' },
        dependencyType: {
          type: 'string',
          enum: ['FS', 'SS', 'FF', 'SF'],
        },
        lagDays: { type: 'integer' },
      },
    },
  }),
];

/** Legacy OD field_keys replaced by enriched schema (removed on reseed). */
export const PLANNER_TASK_LEGACY_FIELD_KEYS = [
  'projectRecordKey',
] as const;

export function getPlannerTaskFields(): PlannerManageFieldDescriptor[] {
  return PLANNER_TASK_FIELDS;
}
