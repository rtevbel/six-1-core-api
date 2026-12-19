import {
  findUnknownTaskDefaultKeys,
  mergeEmptyOnlyDefaults,
  parseStepExtensionsForTaskSeed,
  resolveContextDefaultValues,
  resolveTaskDueUtc,
} from './task-defaults.util';

describe('task-defaults.util', () => {
  it('parses allowlisted taskDefaults and seedTask flag', () => {
    const parsed = parseStepExtensionsForTaskSeed({
      seedTask: false,
      taskDefaults: {
        priority: 'high',
        estimatedDuration: 4,
        unknownKey: 'x',
      },
    });

    expect(parsed.seedTask).toBe(false);
    expect(parsed.taskDefaults).toEqual({
      priority: 'high',
      estimatedDuration: 4,
    });
  });

  it('defaults seedTask to true and taskDefaults to empty', () => {
    expect(parseStepExtensionsForTaskSeed(null)).toEqual({
      seedTask: true,
      taskDefaults: {},
    });
  });

  it('keeps dueDate and dueInDays as first-class taskDefaults', () => {
    const parsed = parseStepExtensionsForTaskSeed({
      taskDefaults: { dueInDays: 3, dueDate: '2026-12-20T00:00:00.000Z' },
    });
    expect(parsed.taskDefaults).toEqual({
      dueInDays: 3,
      dueDate: '2026-12-20T00:00:00.000Z',
    });
  });

  it('resolves dueDate ahead of dueInDays', () => {
    expect(
      resolveTaskDueUtc(
        { dueDate: '2026-12-20T00:00:00.000Z', dueInDays: 9 },
        new Date('2026-12-18T00:00:00.000Z'),
      )?.toISOString(),
    ).toBe('2026-12-20T00:00:00.000Z');
    expect(
      resolveTaskDueUtc(
        { dueInDays: 2 },
        new Date('2026-12-18T00:00:00.000Z'),
      )?.toISOString(),
    ).toBe('2026-12-20T00:00:00.000Z');
  });

  it('finds unknown taskDefaults keys for authoring validation', () => {
    expect(
      findUnknownTaskDefaultKeys({
        taskDefaults: { priority: 'low', foo: 1, bar: 2 },
      }),
    ).toEqual(['foo', 'bar']);
  });

  it('merges defaults into empty fields only', () => {
    expect(
      mergeEmptyOnlyDefaults(
        { name: 'Kept', description: '', city: null },
        { name: 'Ignored', description: 'Filled', city: 'Emmeloord', extra: 1 },
      ),
    ).toEqual({
      name: 'Kept',
      description: 'Filled',
      city: 'Emmeloord',
      extra: 1,
    });
  });

  it('resolves defaultValues from process context', () => {
    expect(
      resolveContextDefaultValues({
        defaultValues: { name: 'From defaults' },
        prefill: { name: 'From prefill' },
      }),
    ).toEqual({ name: 'From defaults' });

    expect(
      resolveContextDefaultValues({ prefill: { name: 'From prefill' } }),
    ).toEqual({ name: 'From prefill' });

    expect(resolveContextDefaultValues({})).toBeNull();
  });
});
