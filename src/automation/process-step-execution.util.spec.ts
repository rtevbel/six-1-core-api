import {
  isCompletionCauseAllowed,
  parseProcessStepExecutionConfig,
  toExecutionLogCause,
} from './process-step-execution.util';

describe('parseProcessStepExecutionConfig', () => {
  it('defaults to dp_runner + manual when extensions are empty', () => {
    expect(parseProcessStepExecutionConfig(null)).toEqual({
      workSurface: 'dp_runner',
      completeOn: 'manual',
    });
  });

  it('reads configured workSurface and completeOn', () => {
    expect(
      parseProcessStepExecutionConfig({
        workSurface: 'planner',
        completeOn: 'planner_commit',
      }),
    ).toEqual({
      workSurface: 'planner',
      completeOn: 'planner_commit',
    });
  });

  it('ignores unknown values', () => {
    expect(
      parseProcessStepExecutionConfig({
        workSurface: 'email',
        completeOn: 'Planning',
      }),
    ).toEqual({
      workSurface: 'dp_runner',
      completeOn: 'manual',
    });
  });
});

describe('isCompletionCauseAllowed', () => {
  it('allows any cause when completeOn is manual', () => {
    expect(isCompletionCauseAllowed('manual', 'manual')).toBe(true);
    expect(isCompletionCauseAllowed('manual', 'planner_commit')).toBe(true);
  });

  it('requires matching cause for planner_commit and bound_task_done', () => {
    expect(isCompletionCauseAllowed('planner_commit', 'manual')).toBe(false);
    expect(isCompletionCauseAllowed('planner_commit', 'planner_commit')).toBe(
      true,
    );
    expect(isCompletionCauseAllowed('bound_task_done', 'manual')).toBe(false);
    expect(isCompletionCauseAllowed('bound_task_done', 'bound_task_done')).toBe(
      true,
    );
  });

  it('allows system completions regardless of completeOn', () => {
    expect(isCompletionCauseAllowed('bound_task_done', 'system')).toBe(true);
  });
});

describe('toExecutionLogCause', () => {
  it('maps configured completion causes onto the execution-log enum', () => {
    expect(toExecutionLogCause('planner_commit')).toBe('system');
    expect(toExecutionLogCause('bound_task_done')).toBe('system');
    expect(toExecutionLogCause('manual')).toBe('manual');
  });
});
