export interface ProcessTemplateStepUiExtension {
  icon?: string;
  color?: string;
  helpText?: string;
  groupName?: string;
}

/** Allowlisted defaults copied onto process-controlled tasks at seed time. */
export interface ProcessTemplateStepTaskDefaults {
  name?: string;
  description?: string | null;
  priority?: string;
  estimatedDuration?: number;
  effortHours?: number | null;
  schedulingMode?: string;
  defaultShiftHours?: number;
  statusControl?: 'process' | 'hybrid' | 'manual' | string;
  primaryAssigneeId?: number | null;
  teamId?: number | null;
  dueDate?: string | null;
  dueInDays?: number | null;
}

/**
 * Runner authoring extensions stored in `process_template_steps.step_extensions_json`.
 * `requiredPermissions` may also be set here; persisted on `required_permissions`.
 */
export interface ProcessTemplateStepExtensionView {
  visibleWhen?: Record<string, unknown> | null;
  allowSkip?: boolean;
  autoAdvanceWhen?: Record<string, unknown> | null;
  parallelGroupId?: string | null;
  ui?: ProcessTemplateStepUiExtension | null;
  requiredPermissions?: string[] | null;
  /** When false, task seed skips this step (e.g. Planning / project-create step). */
  seedTask?: boolean;
  /** Field defaults for process-controlled tasks created from this step. */
  taskDefaults?: ProcessTemplateStepTaskDefaults | null;
  /** Staff surface that should own this step: DP Runner, Planner, or bound task. */
  workSurface?: 'dp_runner' | 'planner' | 'task' | null;
  /** What completes this step when it is not a DP Runner submit. */
  completeOn?: 'manual' | 'planner_commit' | 'bound_task_done' | null;
}

export interface ProcessTemplateStepExtensionResponse {
  processTemplateStepId: number;
  extensions: ProcessTemplateStepExtensionView;
}
