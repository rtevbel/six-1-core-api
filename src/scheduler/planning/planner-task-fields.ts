import { PlannerManageFieldDescriptor } from '../interfaces/planner-manage.interface';

/**
 * UAT Schedule task / Edit task field schema for Object Runner
 * (`planner_task` standalone object). Paths align with interim
 * `PlannerTaskUpsertDto` / sheet extras until Runner cutover.
 */
function field(
  fieldKey: string,
  label: string,
  dataType: PlannerManageFieldDescriptor['dataType'],
  opts: {
    required?: boolean;
    maxLength?: number;
    enumValues?: string[];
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
    path: opts.path ?? fieldKey,
  };
}

/** Canonical form fields for New Task / Edit Task (UAT §I + §J). */
export const PLANNER_TASK_FIELDS: PlannerManageFieldDescriptor[] = [
  field('taskName', 'Task', 'string', { required: true, maxLength: 255 }),
  field('projectRecordKey', 'Project', 'uuid', { required: true }),
  field('planningPhase', 'Phase', 'enum', {
    enumValues: ['pre', 'plan', 'logistics', 'execute', 'close'],
  }),
  field('tenantUserId', 'Person or team', 'integer'),
  field('planningStatus', 'Planning status', 'enum', {
    enumValues: ['scheduled', 'work_queue'],
  }),
  field('plannedStartUtc', 'Start date', 'datetime', { required: true }),
  field('startHour', 'Start hour', 'number'),
  field('timelineHoursPerDay', 'Timeline hours per day', 'number'),
  field('durationDays', 'Duration in days', 'number'),
  field('totalWorkHours', 'Total work hours', 'number'),
  field('readyPct', 'Progress (%)', 'integer'),
  field('notes', 'Notes', 'string', { maxLength: 4000 }),
  field('planningKind', 'Planning type', 'enum', {
    enumValues: ['task', 'external', 'milestone'],
  }),
  field('deadlineUtc', 'Deadline', 'datetime'),
  field('requiredSkills', 'Required skills', 'string_array', {
    path: 'sheetExtras.requiredSkills',
  }),
  field('partnerRecordKeys', 'Responsible partners', 'string_array', {
    path: 'sheetExtras.partnerRecordKeys',
  }),
  field('assignedEquipmentRecordKeys', 'Assigned equipment', 'string_array', {
    path: 'sheetExtras.assignedEquipmentRecordKeys',
  }),
  field('requiredMaterials', 'Required material', 'string_array', {
    path: 'sheetExtras.requiredMaterials',
  }),
  field('predecessors', 'Predecessors', 'string_array', {
    path: 'sheetExtras.predecessors',
  }),
];

export function getPlannerTaskFields(): PlannerManageFieldDescriptor[] {
  return PLANNER_TASK_FIELDS;
}
