import { afterEach, describe, expect, test, vi } from 'vitest';
import { resolveCollectionSession, resolveIdentifiedSession } from './collection-session';

vi.hoisted(() => {
  process.env.APP_SECRET ??= 'test-app-secret';
});

const base = {
  sourceId: '2e2fc91f-77a7-4e5d-a7b1-18a74c67b4e0',
  ip: '192.0.2.1',
  userAgent: 'Desktop Browser',
  createdAt: new Date('2026-10-15T12:00:00Z'),
};

const sessionId = (overrides: Partial<Parameters<typeof resolveCollectionSession>[0]> = {}) =>
  resolveCollectionSession({ ...base, ...overrides }).sessionId;

const visitId = (overrides: Partial<Parameters<typeof resolveCollectionSession>[0]> = {}) =>
  resolveCollectionSession({ ...base, ...overrides }).visitId;

afterEach(() => {
  delete process.env.ENABLE_CLIENT_SALT;
  delete process.env.SESSION_FROM_DISTINCT_ID;
});

describe('client salt', () => {
  test('is ignored unless ENABLE_CLIENT_SALT is set', () => {
    expect(sessionId({ salt: '2026-10-15' })).toBe(sessionId());
  });

  describe('with ENABLE_CLIENT_SALT', () => {
    test('leaves unsalted session IDs unchanged', () => {
      const unsalted = sessionId();
      process.env.ENABLE_CLIENT_SALT = '1';

      expect(sessionId()).toBe(unsalted);
      expect(sessionId({ salt: '' })).toBe(unsalted);
    });

    test('keeps the same salt on the same session and splits different salts', () => {
      process.env.ENABLE_CLIENT_SALT = '1';

      expect(sessionId({ salt: '2026-10-15' })).toBe(sessionId({ salt: '2026-10-15' }));
      expect(sessionId({ salt: '2026-10-15' })).not.toBe(sessionId({ salt: '2026-10-16' }));
      expect(sessionId({ salt: '2026-10-15' })).not.toBe(sessionId());
    });

    test('still rotates when the server salt period rolls over', () => {
      process.env.ENABLE_CLIENT_SALT = '1';
      const salt = 'fixed-client-value';

      expect(sessionId({ salt })).not.toBe(
        sessionId({ salt, createdAt: new Date('2026-11-15T12:00:00Z') }),
      );
    });
  });
});

describe('session from distinct ID', () => {
  const moved = { ip: '198.51.100.9', userAgent: 'Desktop Browser 2' };

  test('splits an identity across IP and user agent by default', () => {
    expect(sessionId({ distinctId: 'user-1', ...moved })).not.toBe(
      sessionId({ distinctId: 'user-1' }),
    );
  });

  test('gives each client its own visit by default', () => {
    expect(visitId({ distinctId: 'user-1', ...moved })).not.toBe(visitId({ distinctId: 'user-1' }));
  });

  describe('with SESSION_FROM_DISTINCT_ID', () => {
    test('keeps an identity in one session across IP and user agent', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId({ distinctId: 'user-1', ...moved })).toBe(
        sessionId({ distinctId: 'user-1' }),
      );
    });

    test('still gives each client its own visit', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(visitId({ distinctId: 'user-1', ...moved })).not.toBe(
        visitId({ distinctId: 'user-1' }),
      );
    });

    test('keeps one visit for repeat requests from the same client', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(visitId({ distinctId: 'user-1' })).toBe(visitId({ distinctId: 'user-1' }));
    });

    test('gives an identified client the same visit as with the flag off', () => {
      const unflagged = visitId({ distinctId: 'user-1', ...moved });
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(visitId({ distinctId: 'user-1', ...moved })).toBe(unflagged);
    });

    test('still separates different identities', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId({ distinctId: 'user-1' })).not.toBe(sessionId({ distinctId: 'user-2' }));
    });

    test('still separates the same identity on different websites', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId({ distinctId: 'user-1' })).not.toBe(
        sessionId({ distinctId: 'user-1', sourceId: '7c1d5a4e-3b2f-4e6a-9d8c-0f1e2d3c4b5a' }),
      );
    });

    test('still splits an identity by client salt when ENABLE_CLIENT_SALT is set', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';
      process.env.ENABLE_CLIENT_SALT = '1';

      expect(sessionId({ distinctId: 'user-1', salt: '2026-10-15' })).not.toBe(
        sessionId({ distinctId: 'user-1', salt: '2026-10-16' }),
      );
    });

    test('keeps the visit when an identified client moves mid-visit', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';
      const first = resolveCollectionSession({ ...base, distinctId: 'user-1' });

      const next = resolveCollectionSession({
        ...base,
        ...moved,
        distinctId: 'user-1',
        cache: {
          websiteId: base.sourceId,
          sessionId: first.sessionId,
          visitId: first.visitId,
          iat: first.iat,
        },
      });

      expect(next).toMatchObject({
        sessionId: first.sessionId,
        visitId: first.visitId,
        sessionDrift: false,
      });
    });

    test('starts a moved client on its own visit when its cached visit expires', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';
      const first = resolveCollectionSession({ ...base, distinctId: 'user-1' });

      const next = resolveCollectionSession({
        ...base,
        ...moved,
        distinctId: 'user-1',
        cache: {
          websiteId: base.sourceId,
          sessionId: first.sessionId,
          visitId: first.visitId,
          iat: Math.floor(Date.now() / 1000) - 3600,
        },
      });

      expect(next).toMatchObject({ sessionId: first.sessionId, sessionDrift: false });
      expect(next.visitId).not.toBe(first.visitId);
      expect(next.visitId).toBe(visitId({ distinctId: 'user-1', ...moved }));
    });

    test('starts an identifying client on its own visit when its session drifts', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';
      const anonymous = resolveCollectionSession({ ...base, ...moved });

      const identified = resolveCollectionSession({
        ...base,
        ...moved,
        distinctId: 'user-1',
        cache: {
          websiteId: base.sourceId,
          sessionId: anonymous.sessionId,
          visitId: anonymous.visitId,
          iat: Math.floor(Date.now() / 1000),
        },
      });

      expect(identified.sessionDrift).toBe(true);
      expect(identified.visitId).toBe(visitId({ distinctId: 'user-1', ...moved }));
      expect(identified.visitId).not.toBe(visitId({ distinctId: 'user-1' }));
    });

    test('leaves requests without a distinct ID unchanged', () => {
      const anonymous = sessionId();
      const anonymousMoved = sessionId(moved);
      const anonymousVisit = visitId();
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId()).toBe(anonymous);
      expect(sessionId(moved)).toBe(anonymousMoved);
      expect(visitId()).toBe(anonymousVisit);
    });

    test('still rotates when the server salt period rolls over', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId({ distinctId: 'user-1' })).not.toBe(
        sessionId({ distinctId: 'user-1', createdAt: new Date('2026-11-15T12:00:00Z') }),
      );
    });

    test('is a deterministic version 5 UUID', () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';

      expect(sessionId({ distinctId: 'user-1' })).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
      );
    });

    test('never claims a cached anonymous session for the identity', async () => {
      process.env.SESSION_FROM_DISTINCT_ID = '1';
      const anonymous = resolveCollectionSession(base);
      const claimSession = vi.fn(async () => true);

      const session = await resolveIdentifiedSession({
        ...base,
        websiteId: base.sourceId,
        distinctId: 'user-1',
        cache: {
          websiteId: base.sourceId,
          sessionId: anonymous.sessionId,
          visitId: anonymous.visitId,
          iat: Math.floor(Date.now() / 1000),
        },
        claimSession,
      });

      expect(session.sessionId).toBe(sessionId({ distinctId: 'user-1', ...moved }));
      expect(claimSession).not.toHaveBeenCalled();
    });
  });
});

describe('resolveIdentifiedSession', () => {
  const anonymous = resolveCollectionSession(base);
  const cache = {
    websiteId: base.sourceId,
    sessionId: anonymous.sessionId,
    visitId: anonymous.visitId,
    iat: Math.floor(Date.now() / 1000),
  };
  const identified = (claimSession: () => Promise<boolean>) =>
    resolveIdentifiedSession({
      ...base,
      websiteId: base.sourceId,
      distinctId: 'user-1',
      cache,
      claimSession,
    });

  test('reuses the anonymous session once the identity claims it', async () => {
    const session = await identified(async () => true);

    expect(session.sessionId).toBe(anonymous.sessionId);
    expect(session.visitId).toBe(anonymous.visitId);
    expect(session.sessionDrift).toBe(false);
  });

  test('starts an identified session when the claim is refused', async () => {
    const session = await identified(async () => false);

    expect(session.sessionId).toBe(sessionId({ distinctId: 'user-1' }));
  });

  test('starts an identified session when the claim fails', async () => {
    const session = await identified(async () => {
      throw new Error('unavailable');
    });

    expect(session.sessionId).toBe(sessionId({ distinctId: 'user-1' }));
  });
});
