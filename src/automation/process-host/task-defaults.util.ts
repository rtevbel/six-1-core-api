/**
 * Allowlisted keys copied from `step_extensions_json.taskDefaults` onto seeded tasks.
 * Unknown keys are ignored (and should be rejected at template authoring validation).
 */
export const TASK_DEFAULTS_ALLOWLIST = [
  'name',
  'description',
  'priority',
  'estimatedDuration',
  'effortHours',
  'schedulingMode',
  'defaultShiftHours',
  'statusControl',
  'primaryAssigneeId',
  'teamId',
  'dueDate',
  'dueInDays',
] as const;

export type TaskDefaultsAllowlistKey = (typeof TASK_DEFAULTS_ALLOWLIST)[number];

export interface StepTaskDefaults {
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
  /** ISO-8601 due instant copied onto `tasks.finish_constraint_utc`. */
  dueDate?: string | null;
  /** Relative due offset in days from seed time. */
  dueInDays?: number | null;
}

export interface ParsedStepExtensions {
  taskDefaults: StepTaskDefaults;
  /** When false, deferred/project seed skips creating a task for this step. */
  seedTask: boolean;
}

const ALLOWLIST_SET = new Set<string>(TASK_DEFAULTS_ALLOWLIST);

export function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (value == null) {
    return null;
  }
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return null;
}

/**
 * Extracts allowlisted `taskDefaults` and `seedTask` flag from step extensions.
 */
export function parseStepExtensionsForTaskSeed(
  stepExtensionsJson: unknown,
): ParsedStepExtensions {
  const root = parseJsonObject(stepExtensionsJson) ?? {};
  const seedTask = root.seedTask === false ? false : true;
  const rawDefaults = parseJsonObject(root.taskDefaults) ?? {};
  const taskDefaults: StepTaskDefaults = {};

  for (const key of Object.keys(rawDefaults)) {
    if (!ALLOWLIST_SET.has(key)) {
      continue;
    }
    const value = rawDefaults[key];
    if (value === undefined) {
      continue;
    }
    (taskDefaults as Record<string, unknown>)[key] = value;
  }

  return { taskDefaults, seedTask };
}

/**
 * Rejects unknown `taskDefaults` keys at template authoring time.
 * Returns list of invalid keys (empty = ok).
 */
export function findUnknownTaskDefaultKeys(
  stepExtensionsJson: unknown,
): string[] {
  const root = parseJsonObject(stepExtensionsJson);
  if (!root) {
    return [];
  }
  const rawDefaults = parseJsonObject(root.taskDefaults);
  if (!rawDefaults) {
    return [];
  }
  return Object.keys(rawDefaults).filter((k) => !ALLOWLIST_SET.has(k));
}

/**
 * Resolves a task due instant from `taskDefaults.dueDate` or `dueInDays`.
 */
export function resolveTaskDueUtc(
  taskDefaults: StepTaskDefaults,
  now: Date = new Date(),
): Date | null {
  if (typeof taskDefaults.dueDate === 'string' && taskDefaults.dueDate.trim()) {
    const parsed = new Date(taskDefaults.dueDate);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  const dueInDays = Number(taskDefaults.dueInDays);
  if (Number.isFinite(dueInDays) && dueInDays >= 0) {
    return new Date(now.getTime() + dueInDays * 24 * 60 * 60 * 1000);
  }

  return null;
}

/**
 * Merge process-context defaultValues into empty target fields only.
 */
export function mergeEmptyOnlyDefaults(
  current: Record<string, unknown>,
  defaults: Record<string, unknown> | null | undefined,
): Record<string, unknown> {
  if (!defaults || typeof defaults !== 'object') {
    return { ...current };
  }
  const merged = { ...current };
  for (const [key, value] of Object.entries(defaults)) {
    if (value === undefined) {
      continue;
    }
    const existing = merged[key];
    const isEmpty =
      existing === undefined ||
      existing === null ||
      (typeof existing === 'string' && existing.trim() === '');
    if (isEmpty) {
      merged[key] = value;
    }
  }
  return merged;
}

/**
 * Resolve defaultValues map from process instance context for runner/bindings.
 */
export function resolveContextDefaultValues(
  context: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  if (!context) {
    return null;
  }
  const fromDefaultValues = parseJsonObject(context.defaultValues);
  if (fromDefaultValues) {
    return fromDefaultValues;
  }
  const fromPrefill = parseJsonObject(context.prefill);
  if (fromPrefill) {
    return fromPrefill;
  }
  return null;
}
