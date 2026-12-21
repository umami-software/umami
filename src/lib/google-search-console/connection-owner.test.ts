import { describe, expect, test } from 'vitest';
import { isGscConnectionOwnedByWebsite } from './connection-owner';

describe('isGscConnectionOwnedByWebsite', () => {
  test('matches a user-owned connection to a user-owned website', () => {
    expect(
      isGscConnectionOwnedByWebsite(
        { userId: 'user-1', teamId: null },
        { userId: 'user-1', teamId: null },
      ),
    ).toBe(true);
  });

  test('matches a team-owned connection to a team-owned website', () => {
    expect(
      isGscConnectionOwnedByWebsite(
        { userId: null, teamId: 'team-1' },
        { userId: null, teamId: 'team-1' },
      ),
    ).toBe(true);
  });

  test('rejects connections belonging to a previous or different owner', () => {
    expect(
      isGscConnectionOwnedByWebsite(
        { userId: 'user-2', teamId: null },
        { userId: 'user-1', teamId: null },
      ),
    ).toBe(false);
    expect(
      isGscConnectionOwnedByWebsite(
        { userId: null, teamId: 'team-2' },
        { userId: null, teamId: 'team-1' },
      ),
    ).toBe(false);
  });

  test('rejects ownerless websites', () => {
    expect(
      isGscConnectionOwnedByWebsite(
        { userId: 'user-1', teamId: null },
        { userId: null, teamId: null },
      ),
    ).toBe(false);
  });
});
