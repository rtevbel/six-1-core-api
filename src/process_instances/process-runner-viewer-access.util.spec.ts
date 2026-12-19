import { resolveViewerAccess } from './process-runner-viewer-access.util';

describe('resolveViewerAccess', () => {
  const assignee = {
    tenantUserId: 42,
    assignmentOrder: 0,
    isPrimary: true,
  };

  it('returns hidden when step is not visible', () => {
    expect(
      resolveViewerAccess({
        isVisible: false,
        canComplete: true,
        status: 'ready',
        tenantUserId: 42,
        assignees: [assignee],
      }),
    ).toBe('hidden');
  });

  it('returns act for assignee who can complete', () => {
    expect(
      resolveViewerAccess({
        isVisible: true,
        canComplete: true,
        status: 'ready',
        tenantUserId: 42,
        assignees: [assignee],
      }),
    ).toBe('act');
  });

  it('returns hidden for non-assignee on a ready assigned step', () => {
    expect(
      resolveViewerAccess({
        isVisible: true,
        canComplete: true,
        status: 'ready',
        tenantUserId: 99,
        assignees: [assignee],
      }),
    ).toBe('hidden');
  });

  it('returns context for completed visible steps', () => {
    expect(
      resolveViewerAccess({
        isVisible: true,
        canComplete: false,
        status: 'completed',
        tenantUserId: 99,
        assignees: [assignee],
      }),
    ).toBe('context');
  });

  it('returns act when no assignees and canComplete', () => {
    expect(
      resolveViewerAccess({
        isVisible: true,
        canComplete: true,
        status: 'in_progress',
        tenantUserId: 7,
        assignees: [],
      }),
    ).toBe('act');
  });

  it('returns hidden for ready step without complete permission', () => {
    expect(
      resolveViewerAccess({
        isVisible: true,
        canComplete: false,
        status: 'ready',
        tenantUserId: 42,
        assignees: [assignee],
      }),
    ).toBe('hidden');
  });
});
