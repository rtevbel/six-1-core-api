import { parseJsonObject } from './process-host/task-defaults.util';

export const PROCESS_STEP_WORK_SURFACES = [
  'dp_runner',
  'planner',
  'task',
] as const;

export type ProcessStepWorkSurface =
  (typeof PROCESS_STEP_WORK_SURFACES)[number];

export const PROCESS_STEP_COMPLETE_ON = [
  'manual',
  'planner_commit',
  'bound_task_done',
] as const;

export type ProcessStepCompleteOn = (typeof PROCESS_STEP_COMPLETE_ON)[number];

export const PROCESS_STEP_COMPLETION_CAUSES = [
  'event',
  'manual',
  'timer',
  'system',
  'planner_commit',
  'bound_task_done',
] as const;

export type ProcessStepCompletionCause =
  (typeof PROCESS_STEP_COMPLETION_CAUSES)[number];

export interface ProcessStepExecutionConfig {
  workSurface: ProcessStepWorkSurface;
  completeOn: ProcessStepCompleteOn;
}

const WORK_SURFACE_SET = new Set<string>(PROCESS_STEP_WORK_SURFACES);
const COMPLETE_ON_SET = new Set<string>(PROCESS_STEP_COMPLETE_ON);

/**
 * Reads `workSurface` / `completeOn` from step extensions.
 * Unset values keep the historical DP-runner + manual-complete behaviour.
 */
export function parseProcessStepExecutionConfig(
  stepExtensionsJson: unknown,
): ProcessStepExecutionConfig {
  const root = parseJsonObject(stepExtensionsJson) ?? {};
  const workSurface =
    typeof root.workSurface === 'string' && WORK_SURFACE_SET.has(root.workSurface)
      ? (root.workSurface as ProcessStepWorkSurface)
      : 'dp_runner';
  const completeOn =
    typeof root.completeOn === 'string' && COMPLETE_ON_SET.has(root.completeOn)
      ? (root.completeOn as ProcessStepCompleteOn)
      : 'manual';

  return { workSurface, completeOn };
}

/**
 * Whether this completion cause may close a step with the configured `completeOn`.
 * `system` remains allowed so auto-advance / lifecycle hooks keep working.
 */
export function isCompletionCauseAllowed(
  completeOn: ProcessStepCompleteOn,
  cause: ProcessStepCompletionCause | undefined,
): boolean {
  const resolved = cause ?? 'manual';
  if (completeOn === 'manual' || resolved === 'system') {
    return true;
  }
  if (completeOn === 'planner_commit') {
    return resolved === 'planner_commit';
  }
  if (completeOn === 'bound_task_done') {
    return resolved === 'bound_task_done';
  }
  return true;
}

export function toExecutionLogCause(
  cause: ProcessStepCompletionCause | undefined,
): 'event' | 'manual' | 'timer' | 'system' {
  if (cause === 'event' || cause === 'manual' || cause === 'timer') {
    return cause;
  }
  if (cause === 'planner_commit' || cause === 'bound_task_done') {
    return 'system';
  }
  return cause === 'system' ? 'system' : 'manual';
}
