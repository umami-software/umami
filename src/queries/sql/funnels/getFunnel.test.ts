import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getFunnel, getFunnelBreakdown, getFunnelChart, getFunnelTimes } from './getFunnel';

const {
  state,
  prismaRawQuery,
  prismaParseFilters,
  getAddIntervalQuery,
  clickhouseRawQuery,
  clickhouseParseFilters,
} = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaRawQuery: vi.fn(),
  prismaParseFilters: vi.fn(),
  getAddIntervalQuery: vi.fn(),
  clickhouseRawQuery: vi.fn(),
  clickhouseParseFilters: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: prismaRawQuery,
    parseFilters: prismaParseFilters,
    getAddIntervalQuery,
    getDateSQL: (field: string, unit: string) => `pg_date(${field}, ${unit})`,
  },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: clickhouseRawQuery,
    parseFilters: clickhouseParseFilters,
    getDateSQL: (field: string, unit: string) => `ch_date(${field}, ${unit})`,
  },
}));

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: 'and website_event.utm_source = {{utmSource}}',
  joinSessionQuery: 'join session on session.session_id = website_event.session_id',
  cohortQuery: 'join cohort on cohort.session_id = website_event.session_id',
};

const baseParameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
  window: 30,
  steps: [
    { type: 'path', value: '/home' },
    { type: 'path', value: '/checkout' },
  ],
};

beforeEach(() => {
  state.mode = 'prisma';
  prismaRawQuery.mockReset();
  prismaParseFilters.mockReset();
  getAddIntervalQuery.mockReset();
  clickhouseRawQuery.mockReset();
  clickhouseParseFilters.mockReset();

  prismaParseFilters.mockReturnValue(parseFiltersResult);
  clickhouseParseFilters.mockReturnValue(parseFiltersResult);
  getAddIntervalQuery.mockReturnValue('add_interval(l.created_at, 30 minute)');
  // formatResults reads results[0].count etc, so provide numeric counts
  prismaRawQuery.mockResolvedValue([{ count: 100 }, { count: 40 }]);
  clickhouseRawQuery.mockResolvedValue([{ count: 100 }, { count: 40 }]);
});

describe.each(['prisma', 'clickhouse'] as const)('%s step fields', mode => {
  test.each([false, true])(
    'keeps global, step and custom filters separate (strict=%s)',
    async strict => {
      state.mode = mode;
      const pg = mode === 'prisma';
      // Load the real filter compiler without connecting to a database.
      if (pg) vi.stubEnv('DATABASE_URL', 'postgresql://localhost/umami_test');
      const db = pg
        ? await vi.importActual<typeof import('@/lib/prisma')>('@/lib/prisma')
        : await vi.importActual<typeof import('@/lib/clickhouse')>('@/lib/clickhouse');
      (pg ? prismaParseFilters : clickhouseParseFilters).mockImplementation(
        db.default.parseFilters,
      );
      vi.unstubAllEnvs();
      const steps = [
        {
          type: 'path',
          value: '/RSVP',
          filters: [
            { property: 'utmCampaign', operator: 'eq', value: 'invite' },
            { property: 'query', operator: 'c', value: 'x=1' },
          ],
        },
        {
          type: 'event',
          value: 'rsvp_success',
          filters: [
            { property: 'country', operator: 'eq', value: 'custom' },
            { source: 'field' as const, property: 'country', operator: 'neq', value: 'US' },
            {
              source: 'field' as const,
              property: 'utmCampaign',
              operator: 'dnc',
              value: 'reminder',
            },
          ],
        },
      ];
      await getFunnel('website-1', { ...baseParameters, steps, strict }, { query: 'global' });
      const [sql, params] = (pg ? prismaRawQuery : clickhouseRawQuery).mock.calls[0];
      const [first, second] = sql.split('level2 AS');
      expect(first).toContain(
        pg
          ? 'website_event.utm_campaign = ANY({{utmCampaign}})'
          : 'utm_campaign IN {utmCampaign:Array(String)}',
      );
      expect(first).toContain(
        pg
          ? 'url_query ilike {{query1}}'
          : 'positionCaseInsensitive(url_query, {query1:String}) > 0',
      );
      expect(second).toContain(pg ? 'we.event_id in' : 'y.event_id in');
      expect(second).toContain(pg ? "coalesce(session.country, '') != ALL" : 'country NOT IN');
      expect(second).toContain(
        pg
          ? "coalesce(website_event.utm_campaign, '') not ilike"
          : 'positionCaseInsensitive(utm_campaign, {utmCampaign1:String}) = 0',
      );
      if (pg) expect(second).toContain('inner join session');
      expect(second).toContain('from event_data');
      expect(params).toMatchObject({
        query: ['global'],
        query1: pg ? '%x=1%' : 'x=1',
        utmCampaign: ['invite'],
        utmCampaign1: pg ? '%reminder%' : 'reminder',
        country: ['US'],
        f_1_0_k: 'country',
        f_1_0_v: 'custom',
      });
    },
  );
});

// A landing page's referrer or UTM tags are not on the events after it, so checking the active
// filters on later steps would show a drop-off that never happened.
describe.each([
  ['prisma', prismaRawQuery],
  ['clickhouse', clickhouseRawQuery],
] as const)('%s active filters', (mode, rawQuery) => {
  test.each([false, true])('only decide who enters at step 1 (strict=%s)', async strict => {
    state.mode = mode;
    await getFunnel('website-1', { ...baseParameters, strict }, {});

    const [query] = rawQuery.mock.calls[0];
    const { filterQuery, cohortQuery } = parseFiltersResult;
    const levelOne = query.match(/WITH level1 AS \(([\s\S]*?)\n {10}\)/)[1];

    for (const clause of [filterQuery, cohortQuery]) {
      expect(levelOne).toContain(clause);
      expect(query.split(clause)).toHaveLength(2);
    }
    // Later steps only read the sessions that entered.
    expect(query).toMatch(
      strict || mode === 'clickhouse' ? /in \(select session_id from level1\)/ : /from level1 l/,
    );
  });
});

describe('getFunnel postgres branch', () => {
  test('emits an explicit report start bound for every subsequent step', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: Array.from({ length: 8 }, (_, i) => ({ type: 'path', value: `/step-${i}` })),
      },
      {},
    );

    const [query] = prismaRawQuery.mock.calls[0];
    const subsequentLevels = query.split(/,\s*level\d+ AS \(/).slice(1);
    expect(subsequentLevels).toHaveLength(7);
    for (const level of subsequentLevels) {
      expect(level.match(/and we\.created_at >= \{\{startDate}}/g)).toHaveLength(1);
    }
  });

  test('builds level CTEs and a UNION sum query, one per step', async () => {
    await getFunnel('website-1', baseParameters, {});

    expect(prismaRawQuery).toHaveBeenCalledTimes(1);
    const [query, params] = prismaRawQuery.mock.calls[0];

    expect(query).toContain('WITH level1 AS');
    expect(query).toContain(', level2 AS');
    expect(query).toContain('select 1 as level, count(distinct(session_id)) as count from level1');
    expect(query).toContain('union ');
    expect(query).toContain('select 2 as level, count(distinct(session_id)) as count from level2');
    expect(query).toContain('ORDER BY level');
    // step values become positional params keyed by index
    expect(params).toMatchObject({ 0: '/home', 1: '/checkout' });
    // merged with parseFilters queryParams
    expect(params).toMatchObject({ websiteId: 'website-1' });
    // level1 filters use equality against {{0}}; level2 against {{1}}
    expect(query).toContain('and url_path = {{0}}');
    expect(query).toContain('and we.url_path = {{1}}');
    // level2 window uses getAddIntervalQuery output
    expect(query).toContain('add_interval(l.created_at, 30 minute)');
    expect(getAddIntervalQuery).toHaveBeenCalledWith('l.created_at ', '30 minute');
  });

  test('wildcard step values switch to LIKE and translate * to %', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/blog/*' },
          { type: 'path', value: '*/thanks' },
        ],
      },
      {},
    );

    const [query, params] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('and url_path like {{0}}');
    expect(query).toContain('and we.url_path like {{1}}');
    expect(params).toMatchObject({ 0: '/blog/%', 1: '%/thanks' });
  });

  // An inner * used to fall through to `=` and silently match nothing.
  test('inner wildcards match as LIKE and % / _ stay literal', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/blog/*/edit' },
          { type: 'path', value: '/my_page' },
        ],
      },
      {},
    );

    const [query, params] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('and url_path like {{0}}');
    expect(query).toContain('and we.url_path = {{1}}');
    expect(params).toMatchObject({ 0: '/blog/%/edit', 1: '/my_page' });
  });

  test('event steps with contains filter emit exists() subqueries and ilike params', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          {
            type: 'event',
            value: 'purchase',
            filters: [{ property: 'plan', operator: 'c', value: 'pro' }],
          },
          { type: 'event', value: 'confirm' },
        ],
      },
      {},
    );

    const [query, params] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('and event_name = {{0}}');
    expect(query).toContain('and exists (');
    expect(query).toContain('_ed0_0.data_key = {{f_0_0_k}}');
    expect(query).toContain('ilike {{f_0_0_v}}');
    // contains -> ilike operator, value wrapped in % ... %
    expect(params).toMatchObject({ f_0_0_k: 'plan', f_0_0_v: '%pro%' });
  });

  test('filter operators map to the expected SQL operators', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          {
            type: 'event',
            value: 'e',
            filters: [
              { property: 'a', operator: 'eq', value: 'x' },
              { property: 'b', operator: 'neq', value: 'y' },
              { property: 'c', operator: 'dnc', value: 'z' },
            ],
          },
          { type: 'event', value: 'f' },
        ],
      },
      {},
    );

    const [query, params] = prismaRawQuery.mock.calls[0];
    // eq -> '=' with raw value
    expect(query).toContain('= {{f_0_0_v}}');
    expect(params).toMatchObject({ f_0_0_v: 'x' });
    // neq -> '!=' with raw value
    expect(query).toContain('!= {{f_0_1_v}}');
    expect(params).toMatchObject({ f_0_1_v: 'y' });
    // dnc -> 'not ilike' with wrapped value
    expect(query).toContain('not ilike {{f_0_2_v}}');
    expect(params).toMatchObject({ f_0_2_v: '%z%' });
  });

  // Custom and performance events carry the page's url_path, so an untyped path step would match them.
  test('path steps match only pageviews and event steps only custom events', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/page-2' },
          { type: 'event', value: 'contact-cta' },
        ],
      },
      {},
    );

    const [query] = prismaRawQuery.mock.calls[0];
    const [levelOne, levelTwo] = query.split(', level2 AS (');
    expect(levelOne).toContain('and website_event.event_type = 1');
    expect(levelTwo).toContain('and we.event_type = 2');
  });

  test('non-strict funnels do not number session events', async () => {
    await getFunnel('website-1', baseParameters, {});

    const [query] = prismaRawQuery.mock.calls[0];
    expect(query).not.toContain('ordered_events');
    expect(query).toContain('join website_event we');
  });

  test('a pageview matching two consecutive paths cannot convert by itself', async () => {
    const steps = ['/products/*', '/products/42'].map(value => ({ type: 'path', value }));
    await getFunnel('website-1', { ...baseParameters, steps }, {});

    const [query] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('we.event_id != l.event_id');
    expect(query).toContain('we.created_at between l.created_at and');
  });

  // /page-1 -> /page-2 -> /contact must not count for /page-1 -> /contact in strict mode.
  test('strict steps must be the very next pageview or custom event in the session', async () => {
    await getFunnel('website-1', { ...baseParameters, strict: true }, {});

    const [query] = prismaRawQuery.mock.calls[0];
    const orderedEvents = query.match(/ordered_events AS \(([\s\S]*?)\n\s*\)/)[1];

    // Every pageview and custom event counts as in between, but never performance rows.
    expect(orderedEvents).toContain('event_type in (1, 2)');
    expect(orderedEvents).toContain(
      'row_number() over (partition by session_id order by created_at, event_type desc, event_id) as seq',
    );
    expect(orderedEvents).toContain('session_id in (select session_id from level1)');
    // Global filters must not remove in-between events and make two steps look adjacent.
    expect(orderedEvents).not.toContain('utm_source');

    expect(query).toContain('on we.session_id = p.session_id and we.seq = p.seq + 1');
    expect(query).not.toContain('join website_event we');
    // The window still applies on top of adjacency.
    expect(query).toContain('add_interval(l.created_at, 30 minute)');
  });

  test('formatResults computes dropoff / remaining relative to first step', async () => {
    prismaRawQuery.mockResolvedValue([{ count: 100 }, { count: 40 }]);

    const result = await getFunnel('website-1', baseParameters, {});

    expect(result[0]).toMatchObject({ visitors: 100, previous: 0, dropped: 0, remaining: 1 });
    expect(result[1]).toMatchObject({
      visitors: 40,
      previous: 100,
      dropped: 60,
      remaining: 0.4,
    });
    expect(result[1].dropoff).toBeCloseTo(0.6);
  });
});

describe('getFunnel clickhouse branch', () => {
  beforeEach(() => {
    state.mode = 'clickhouse';
  });

  test('builds level CTEs, step filter predicate and UNION ALL sum query', async () => {
    await getFunnel('website-1', baseParameters, {});

    expect(clickhouseRawQuery).toHaveBeenCalledTimes(1);
    expect(prismaRawQuery).not.toHaveBeenCalled();
    const [query, params] = clickhouseRawQuery.mock.calls[0];

    expect(query).toContain('WITH level1 AS');
    expect(query).toContain(', step_events AS');
    expect(query).toContain(', level2 AS');
    expect(query).toContain('union all ');
    expect(query).toContain('and website_id = {websiteId:UUID}');
    // step filter predicate uses param0/param1
    expect(query).toContain('url_path = {param0:String}');
    expect(query).toContain('y.url_path = {param1:String}');
    // window interval expressed inline
    expect(query).toContain('x.created_at + interval 30 minute');
    expect(params).toMatchObject({ param0: '/home', param1: '/checkout', websiteId: 'website-1' });
  });

  test('wildcard values switch to LIKE with % substitution', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/a/*' },
          { type: 'path', value: '/b' },
        ],
      },
      {},
    );

    const [query, params] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('url_path like {param0:String}');
    expect(params).toMatchObject({ param0: '/a/%', param1: '/b' });
  });

  test('inner wildcards match as LIKE with literal % and _ escaped', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/docs/*/v2_*' },
          { type: 'path', value: '/b' },
        ],
      },
      {},
    );

    const [query, params] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('url_path like {param0:String}');
    expect(params).toMatchObject({ param0: '/docs/%/v2\\_%', param1: '/b' });
  });

  test('event data filters emit event_id IN subqueries with typed params', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          {
            type: 'event',
            value: 'purchase',
            filters: [{ property: 'plan', operator: 'c', value: 'pro' }],
          },
          { type: 'event', value: 'confirm' },
        ],
      },
      {},
    );

    const [query, params] = clickhouseRawQuery.mock.calls[0];
    // first step reads website_event directly
    expect(query).toContain('and website_event.event_id in (');
    expect(query).toContain('data_key = {f_0_0_k:String}');
    expect(query).toContain('like {f_0_0_v:String}');
    expect(params).toMatchObject({ f_0_0_k: 'plan', f_0_0_v: '%pro%' });
  });

  // Custom and performance events carry the page's url_path, so an untyped path step would match them.
  test('path steps match only pageviews and event steps only custom events', async () => {
    await getFunnel(
      'website-1',
      {
        ...baseParameters,
        steps: [
          { type: 'path', value: '/page-2' },
          { type: 'event', value: 'contact-cta' },
        ],
      },
      {},
    );

    const [query] = clickhouseRawQuery.mock.calls[0];
    expect(query).toMatch(/and event_type = 1\s+and url_path = \{param0:String}/);
    expect(query).toContain('where ((event_type = 2 and event_name = {param1:String}) )');
    expect(query).toContain('and y.event_type = 2');
  });

  test('non-strict funnels do not number session events', async () => {
    await getFunnel('website-1', baseParameters, {});

    const [query] = clickhouseRawQuery.mock.calls[0];
    expect(query).not.toContain('next_events');
    expect(query).toContain('join step_events y');
  });

  test('a pageview matching two consecutive paths cannot convert by itself', async () => {
    const steps = ['/products/*', '/products/42'].map(value => ({ type: 'path', value }));
    await getFunnel('website-1', { ...baseParameters, steps }, {});

    const [query] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('y.event_id != x.event_id');
    expect(query).toContain('y.created_at between x.created_at and');
  });

  // /page-1 -> /page-2 -> /contact must not count for /page-1 -> /contact in strict mode.
  test('strict steps must be the very next pageview or custom event in the session', async () => {
    await getFunnel('website-1', { ...baseParameters, strict: true }, {});

    const [query] = clickhouseRawQuery.mock.calls[0];
    const nextEvents = query.match(/next_events AS \(([\s\S]*?)\n\s*\)\s*\n\s*, level2/)?.[1] ?? '';

    // Every pageview and custom event counts as in between, but never performance rows.
    expect(nextEvents).toContain('event_type in (1, 2)');
    // Timestamps are whole seconds, so a click and the page it opens often tie. The click must
    // sort first, or /page-2 -> click -> /contact would wrongly pass as /page-2 -> /contact.
    expect(nextEvents).toContain(
      'window w as (partition by session_id order by created_at, event_type desc, event_id\n                rows between current row and 1 following)',
    );
    expect(nextEvents).toContain('leadInFrame(event_id) over w as next_event_id');
    // Duplicate rows would otherwise look like an event in between.
    expect(nextEvents).toContain('select distinct event_id');
    expect(nextEvents).toContain('session_id in (select session_id from level1)');
    // Global filters must not remove in-between events and make two steps look adjacent.
    expect(nextEvents).not.toContain('utm_source');
    // A session's last event has no next event and must never match a step.
    expect(nextEvents).toContain('where next_event_type != 0');

    // ClickHouse recomputes a CTE at every reference, so each step joins it only once.
    expect(query.match(/join next_events y\s+on y\.prev_event_id = x\.event_id/g)).toHaveLength(1);
    expect(query).not.toContain('step_events');
    expect(query).toContain('x.created_at + interval 30 minute');
  });
});

describe.each([
  ['prisma', prismaRawQuery, 'pg_date'],
  ['clickhouse', clickhouseRawQuery, 'ch_date'],
] as const)('getFunnelChart %s branch', (mode, rawQuery, dateFn) => {
  beforeEach(() => {
    state.mode = mode;
  });

  // Each session counts once, by first entry, so buckets add up to the first and last steps.
  test('buckets sessions by first entry and counts those that reached the last step', async () => {
    rawQuery.mockResolvedValue([{ t: '2026-05-18', entered: '10', converted: '3' }]);

    const result = await getFunnelChart('website-1', { ...baseParameters, unit: 'day' }, {});
    const [query] = rawQuery.mock.calls[0];

    expect(query).toContain('min(created_at) as first_at\n      from level1');
    expect(query).toContain(`${dateFn}(first_at, day) as t`);
    expect(query).toContain('session_id in (select session_id from level2)');
    expect(result).toEqual([{ t: '2026-05-18', entered: 10, converted: 3 }]);
  });
});

describe.each([
  ['prisma', prismaRawQuery, 'percentile_disc(0.5)', 'l'],
  ['clickhouse', clickhouseRawQuery, 'quantileExactLow(0.5)', 'x'],
] as const)('getFunnelTimes %s branch', (mode, rawQuery, median, prev) => {
  beforeEach(() => {
    state.mode = mode;
  });

  // Each step is timed from the previous one; level 0 is the whole funnel.
  test('measures each step from the previous one and the funnel from first to last', async () => {
    rawQuery.mockResolvedValue([
      { level: 2, sessions: 5, median: 42 },
      { level: 0, sessions: 0, median: 0 },
    ]);

    const result = await getFunnelTimes('website-1', baseParameters, {});
    const [query] = rawQuery.mock.calls[0];

    expect(query).toContain(median);
    // Steps are timed from the matched previous event, not each step's earliest event, so a
    // retried step 1 cannot stretch the time of a later conversion.
    expect(query).toContain(`max(${prev}.created_at) as prev_at`);
    expect(query).toContain(`max(${prev}.start_at) as start_at`);
    expect(query).toMatch(
      /select 2 as level,[\s\S]*?prev_at[\s\S]*?from level2\s+group by session_id/,
    );
    expect(query).toMatch(
      /select 0 as level,[\s\S]*?start_at[\s\S]*?from level2\s+group by session_id/,
    );
    // No sessions means no median, not a median of 0.
    expect(result).toEqual({ total: null, steps: [null, 42] });
  });
});

describe('getFunnelBreakdown', () => {
  // The column is interpolated into SQL, so only allowed attributes may reach the query.
  test('rejects fields outside the allowed session attributes without querying', async () => {
    await expect(
      getFunnelBreakdown('website-1', { ...baseParameters, field: 'url_path' }, {}),
    ).rejects.toThrow('Unsupported funnel breakdown field');
    expect(prismaRawQuery).not.toHaveBeenCalled();
  });

  test('postgres reads the attribute from the session row', async () => {
    prismaRawQuery.mockResolvedValue([
      { level: 1, name: 'mobile', count: 10 },
      { level: 2, name: 'mobile', count: 4 },
      { level: 1, name: 'desktop', count: 20 },
    ]);

    const result = await getFunnelBreakdown(
      'website-1',
      { ...baseParameters, field: 'device' },
      {},
    );
    const [query] = prismaRawQuery.mock.calls[0];

    expect(query).toContain("coalesce(session.device, '') as name");
    // Sorted by first-step visitors; steps a value never reached count as 0.
    expect(result).toEqual([
      { name: 'desktop', visitors: [20, 0] },
      { name: 'mobile', visitors: [10, 4] },
    ]);
  });

  // Attributes can change within a session, so ClickHouse takes the first event's value.
  test('clickhouse takes the value from the session first event', async () => {
    state.mode = 'clickhouse';
    clickhouseRawQuery.mockResolvedValue([]);

    await getFunnelBreakdown('website-1', { ...baseParameters, field: 'device' }, {});
    const [query] = clickhouseRawQuery.mock.calls[0];

    expect(query).toContain('argMin(device, created_at) as name');
  });

  // UTM tags are only on the landing page, so sources come from the session's first event in the
  // range, not from the event that entered the funnel.
  test('postgres reads sources from the session first event', async () => {
    prismaRawQuery.mockResolvedValue([]);

    await getFunnelBreakdown('website-1', { ...baseParameters, field: 'utmSource' }, {});
    const [query] = prismaRawQuery.mock.calls[0];

    expect(query).toContain('select distinct on (website_event.session_id)');
    expect(query).toContain("coalesce(website_event.utm_source, '') as name");
    expect(query).toContain('website_event.session_id in (select session_id from level1)');
    expect(query).toContain('order by website_event.session_id, website_event.created_at');
  });

  test('clickhouse reads sources from the session first event, not the funnel entry', async () => {
    state.mode = 'clickhouse';
    clickhouseRawQuery.mockResolvedValue([]);

    await getFunnelBreakdown('website-1', { ...baseParameters, field: 'referrer' }, {});
    const [query] = clickhouseRawQuery.mock.calls[0];

    expect(query).toMatch(
      /argMin\(referrer_domain, created_at\) as name\s+from website_event\s+where website_id/,
    );
    expect(query).toContain('session_id in (select session_id from level1)');
  });
});

describe.each(['prisma', 'clickhouse'] as const)('%s numeric property step filter', mode => {
  // Numbers are stored padded to four decimals (19.9900); typing 19.99 in a
  // funnel step must match the same row as picking the 19.9900 suggestion.
  test('compares numeric rows against number_value for an equality filter', async () => {
    state.mode = mode;
    const steps = [
      { type: 'path', value: '/own-cart' },
      {
        type: 'event',
        value: 'own-buy',
        filters: [{ property: 'price', operator: 'eq', value: '19.99' }],
      },
    ];

    await getFunnel('website-1', { ...baseParameters, steps }, {});
    const [sql, params] = (mode === 'prisma' ? prismaRawQuery : clickhouseRawQuery).mock.calls[0];

    expect(params).toMatchObject({ f_1_0_k: 'price', f_1_0_v: '19.99' });
    if (mode === 'prisma') {
      expect(sql).toContain(
        'case when _ed1_0.data_type = 2 then _ed1_0.number_value = {{f_1_0_v::numeric}} ' +
          'else _ed1_0.string_value = {{f_1_0_v}} end',
      );
    } else {
      expect(sql).toContain(
        'multiIf(data_type = 2, number_value = toDecimal128OrNull({f_1_0_v:String}, 4), ' +
          'string_value = {f_1_0_v:String})',
      );
    }
  });

  // The trimmed value must reach the comparison, and a non-zero digit past
  // the stored Decimal scale of 4 must not be truncated into a match.
  test.each([
    ['eq', ' 19.99 ', '19.99', false],
    ['eq', '19.99000', '19.99000', false],
    ['eq', '19.99009', '19.99009', true],
    ['neq', '19.99009', '19.99009', true],
  ] as const)(
    'handles precision and whitespace for %s %s',
    async (operator, value, param, beyondScale) => {
      state.mode = mode;
      const steps = [
        { type: 'path', value: '/own-cart' },
        {
          type: 'event',
          value: 'own-buy',
          filters: [{ property: 'price', operator, value }],
        },
      ];

      await getFunnel('website-1', { ...baseParameters, steps }, {});
      const [sql, params] = (mode === 'prisma' ? prismaRawQuery : clickhouseRawQuery).mock.calls[0];
      const op = operator === 'eq' ? '=' : '!=';

      expect(params).toMatchObject({ f_1_0_k: 'price', f_1_0_v: param });
      if (mode === 'prisma') {
        expect(sql).toContain(
          beyondScale
            ? `case when _ed1_0.data_type = 2 then ${operator === 'eq' ? 'false' : 'true'} ` +
                `else _ed1_0.string_value ${op} {{f_1_0_v}} end`
            : `case when _ed1_0.data_type = 2 then _ed1_0.number_value ${op} {{f_1_0_v::numeric}} ` +
                `else _ed1_0.string_value ${op} {{f_1_0_v}} end`,
        );
      } else {
        expect(sql).toContain(
          beyondScale
            ? `multiIf(data_type = 2, ${operator === 'eq' ? 0 : 1}, string_value ${op} {f_1_0_v:String})`
            : `multiIf(data_type = 2, number_value ${op} toDecimal128OrNull({f_1_0_v:String}, 4), ` +
                `string_value ${op} {f_1_0_v:String})`,
        );
      }
    },
  );
});
