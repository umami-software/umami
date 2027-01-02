import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { QueryFilters } from '@/lib/types';
import { getGoal, getGoalBreakdown, getGoalChart, getGoalSummary, getGoalsStats } from './getGoal';

const { state, prismaRawQuery, clickhouseRawQuery } = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaRawQuery: vi.fn(),
  clickhouseRawQuery: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', async importOriginal => {
  vi.stubEnv('DATABASE_URL', 'postgresql://localhost/umami_test');
  const { default: prisma } = await importOriginal<typeof import('@/lib/prisma')>();
  vi.unstubAllEnvs();
  return { default: { ...prisma, rawQuery: prismaRawQuery } };
});

vi.mock('@/lib/clickhouse', async importOriginal => {
  const { default: clickhouse } = await importOriginal<typeof import('@/lib/clickhouse')>();
  return { default: { ...clickhouse, rawQuery: clickhouseRawQuery } };
});

const baseParameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
  type: 'path',
};

beforeEach(() => {
  prismaRawQuery.mockReset().mockResolvedValue([{ num: 1, total: 2 }]);
  clickhouseRawQuery.mockReset().mockResolvedValue([{ num: 1, total: 2 }]);
});

describe.each([
  ['prisma', prismaRawQuery, '{{value}}'],
  ['clickhouse', clickhouseRawQuery, '{value:String}'],
] as const)('getGoal %s branch', (mode, rawQuery, param) => {
  beforeEach(() => {
    state.mode = mode;
  });

  test('counts all visits but restricts goal events to the goal type', async () => {
    await getGoal(
      'website-1',
      { ...baseParameters, value: '/signup' },
      { eventType: 2, path: 'c.50%' },
    );
    const [sql, params] = rawQuery.mock.calls[0];
    const [visits, conversions] = sql.split('goal_events AS');
    expect(visits).not.toContain('event_type');
    expect(conversions).toContain('website_event.event_type = 1');
    expect(visits).toContain('url_path');
    expect(conversions).toContain('url_path');
    expect(params.path).toBe(mode === 'prisma' ? '%50\\%%' : '50%');
  });

  test('values without * match exactly', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/my_page' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path = ${param}`);
    expect(rawQuery.mock.calls[0][1]).toEqual(expect.objectContaining({ value: '/my_page' }));
  });

  test('trailing * keeps its existing LIKE pattern', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/blog/*' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path like ${param}`);
    expect(rawQuery.mock.calls[0][1]).toEqual(expect.objectContaining({ value: '/blog/%' }));
  });

  // An inner * used to fall through to `=` and silently match nothing.
  test('inner * matches as a wildcard with literal _', async () => {
    await getGoal('website-1', { ...baseParameters, value: '/blog/*/my_edit' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain(`and url_path like ${param}`);
    expect(rawQuery.mock.calls[0][1]).toEqual(
      expect.objectContaining({ value: '/blog/%/my\\_edit' }),
    );
  });
});

describe.each([
  ['prisma', prismaRawQuery],
  ['clickhouse', clickhouseRawQuery],
] as const)('goal views %s branch', (mode, rawQuery) => {
  beforeEach(() => {
    state.mode = mode;
  });

  // Every view reads the same goal_events CTE, so it can't disagree with the normal view's count.
  test('views share the goal match used by the stats query', async () => {
    rawQuery.mockResolvedValue([{ completions: 0, median: 0, sessions: 0 }]);

    await getGoalSummary('website-1', { ...baseParameters, value: '/my_page' }, {});

    expect(rawQuery.mock.calls[0][0]).toContain('goal_events AS');
    expect(rawQuery.mock.calls[0][0]).toMatch(/and url_path = \{\{?value/);
  });

  // With no converted sessions there is no time to convert, which differs from 0 seconds.
  test('summary has no median when nobody converted', async () => {
    rawQuery.mockResolvedValue([{ completions: '0', median: 0, sessions: '0' }]);

    await expect(
      getGoalSummary('website-1', { ...baseParameters, value: '/my_page' }, {}),
    ).resolves.toEqual({ completions: 0, median: null });
  });

  test('breakdown sorts by visitors and parses counts', async () => {
    rawQuery.mockResolvedValue([
      { name: 'mobile', visitors: '10', converted: '1' },
      { name: 'desktop', visitors: '20', converted: '5' },
    ]);

    await expect(
      getGoalBreakdown('website-1', { ...baseParameters, value: '/x', field: 'device' }, {}),
    ).resolves.toEqual([
      { name: 'desktop', visitors: 20, converted: 5 },
      { name: 'mobile', visitors: 10, converted: 1 },
    ]);
  });

  // Postgres keeps session attributes on the session row; ClickHouse keeps them on every event.
  test('breakdown reads session attributes for each session', async () => {
    rawQuery.mockResolvedValue([]);

    await getGoalBreakdown('website-1', { ...baseParameters, value: '/x', field: 'language' }, {});
    const [query] = rawQuery.mock.calls[0];

    expect(query).toContain(
      mode === 'prisma'
        ? "coalesce(session.language, '') as name"
        : 'argMin(language, created_at) as name',
    );
  });

  // A visit's referrer is on its first event, not on the session row.
  test('breakdown reads sources from the session first event', async () => {
    rawQuery.mockResolvedValue([]);

    await getGoalBreakdown('website-1', { ...baseParameters, value: '/x', field: 'referrer' }, {});
    const [query] = rawQuery.mock.calls[0];

    expect(query).toContain(
      mode === 'prisma'
        ? "coalesce(website_event.referrer_domain, '') as name"
        : 'argMin(referrer_domain, created_at) as name',
    );
    expect(query).toContain('session_id in (select session_id from visits)');
  });

  // The field is interpolated into SQL, so anything outside the allow list must never reach it.
  test('breakdown rejects unsupported fields before running SQL', async () => {
    await expect(
      getGoalBreakdown('website-1', { ...baseParameters, value: '/x', field: 'url_path' }, {}),
    ).rejects.toThrow('Unsupported goal breakdown field');
    expect(rawQuery).not.toHaveBeenCalled();
  });
});

describe.each([
  ['prisma', prismaRawQuery, (name: string) => `{{${name}}}`],
  ['clickhouse', clickhouseRawQuery, (name: string) => `{${name}:String}`],
] as const)('getGoalsStats %s branch', (mode, rawQuery, param) => {
  const goals = [
    { id: 'a', type: 'path', value: '/pricing' },
    { id: 'b', type: 'event', value: 'sign*' },
  ];

  beforeEach(() => {
    state.mode = mode;
  });

  // The list's goals share one pass over the visits instead of a query each.
  test('measures every goal in one query', async () => {
    rawQuery.mockResolvedValue([{ total: 10, goal0: 4, goal1: '2' }]);

    const stats = await getGoalsStats('website-1', goals, baseParameters, {});

    expect(rawQuery).toHaveBeenCalledTimes(1);
    expect(stats).toEqual({ a: { num: 4, total: 10 }, b: { num: 2, total: 10 } });
  });

  test('matches each goal like getGoal, with its own parameter', async () => {
    rawQuery.mockResolvedValue([{ total: 0 }]);

    await getGoalsStats('website-1', goals, baseParameters, {});

    const [sql, params] = rawQuery.mock.calls[0];
    expect(sql).toContain(`event_type = 1 and url_path = ${param('goal0')}`);
    expect(sql).toContain(`event_type = 2 and event_name like ${param('goal1')}`);
    expect(params).toMatchObject({ goal0: '/pricing', goal1: 'sign%' });
  });

  test('skips the query when there are no goals', async () => {
    expect(await getGoalsStats('website-1', [], baseParameters, {})).toEqual({});
    expect(rawQuery).not.toHaveBeenCalled();
  });
});

// A landing page's referrer or UTM tags are not on the events after it, so checking the active
// filters on the goal event would show no conversions.
describe.each([
  ['prisma', prismaRawQuery],
  ['clickhouse', clickhouseRawQuery],
] as const)('%s active filters', (mode, rawQuery) => {
  const parameters = { ...baseParameters, type: 'event', value: 'signup' };
  const goals = [{ id: 'a', type: 'event', value: 'signup' }];
  const views: [string, (filters: QueryFilters) => Promise<unknown>][] = [
    ['stats', filters => getGoal('website-1', parameters, filters)],
    ['chart', filters => getGoalChart('website-1', parameters, filters)],
    ['summary', filters => getGoalSummary('website-1', parameters, filters)],
    [
      'breakdown',
      filters => getGoalBreakdown('website-1', { ...parameters, field: 'device' }, filters),
    ],
    ['list', filters => getGoalsStats('website-1', goals, parameters, filters)],
  ];

  beforeEach(() => {
    state.mode = mode;
  });

  test.each(views)('only decide which sessions the %s measures', async (view, run) => {
    await run({
      utmSource: 'eq.newsletter',
      cohort_path: 'eq./a',
      cohort_startDate: baseParameters.startDate,
      cohort_endDate: baseParameters.endDate,
    } as QueryFilters);

    const [sql] = rawQuery.mock.calls[0];
    const [sessions, measured] = sql.split('visits AS');

    expect(sessions).toContain('filtered_sessions AS');
    expect(sessions).toMatch(/utm_source (=|IN)/);
    expect(sessions).toContain('cohort');
    expect(measured).not.toContain('utm_source');
    expect(measured).not.toContain('cohort');
    // Visits and goal events read the same sessions, so a rate can't pass 100%.
    expect(measured.match(/in \(select session_id from filtered_sessions\)/g)).toHaveLength(
      view === 'list' ? 1 : 2,
    );
  });

  test.each(views)('leave the %s query alone when there are none', async (_view, run) => {
    await run({});

    expect(rawQuery.mock.calls[0][0]).not.toContain('filtered_sessions');
  });

  test('exclude a session when any of its events has the unwanted value', async () => {
    await getGoal('website-1', parameters, { utmSource: 'neq.newsletter' } as QueryFilters);

    expect(rawQuery.mock.calls[0][0]).toContain(
      mode === 'prisma' ? 'not exists (' : 'session_id not in (',
    );
  });
});
