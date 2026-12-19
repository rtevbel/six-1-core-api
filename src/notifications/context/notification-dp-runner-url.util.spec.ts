import { buildDpRunnerPath } from './notification-dp-runner-url.util';

describe('buildDpRunnerPath', () => {
  it('builds path without step', () => {
    expect(buildDpRunnerPath(173)).toBe('/dp-runner/173');
  });

  it('includes step query when provided', () => {
    expect(buildDpRunnerPath(173, 456)).toBe('/dp-runner/173?step=456');
  });

  it('omits invalid step ids', () => {
    expect(buildDpRunnerPath(173, 0)).toBe('/dp-runner/173');
    expect(buildDpRunnerPath(173, null)).toBe('/dp-runner/173');
  });
});
