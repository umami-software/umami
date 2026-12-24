import { afterEach, describe, expect, test } from 'vitest';
import { clearSessions, setSessions, useSessions } from './sessions';

afterEach(() => {
  useSessions.setState({ websiteId: undefined, sessions: [] });
});

describe('session navigation store', () => {
  test('stores the session list for a website', () => {
    setSessions('website-1', [{ id: 'session-1' }, { id: 'session-2' }]);

    expect(useSessions.getState()).toMatchObject({
      websiteId: 'website-1',
      sessions: [{ id: 'session-1' }, { id: 'session-2' }],
    });
  });

  test('does not clear a newer list from another website', () => {
    setSessions('website-1', [{ id: 'session-1' }]);
    setSessions('website-2', [{ id: 'session-2' }]);

    clearSessions('website-1');

    expect(useSessions.getState()).toMatchObject({
      websiteId: 'website-2',
      sessions: [{ id: 'session-2' }],
    });
  });

  test('clears the active list when its owner unmounts', () => {
    setSessions('website-1', [{ id: 'session-1' }]);

    clearSessions('website-1');

    expect(useSessions.getState()).toMatchObject({
      websiteId: undefined,
      sessions: [],
    });
  });
});
