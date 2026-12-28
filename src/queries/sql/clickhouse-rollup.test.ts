import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import clickhouse from '@/lib/clickhouse';
import { DATA_TYPE, OPERATORS } from '@/lib/constants';
import type { QueryFilters } from '@/lib/types';
import { getEventStats } from './events/getEventStats';
import { getWebsiteEventStats } from './events/getWebsiteEventStats';
import { getWebsiteStats } from './getWebsiteStats';
import { getWebsiteStatsSeries } from './getWebsiteStatsSeries';
import { getWeeklyTraffic } from './getWeeklyTraffic';
import { getPageviewExpandedMetrics } from './pageviews/getPageviewExpandedMetrics';
import { getPageviewMetrics } from './pageviews/getPageviewMetrics';
import { getPageviewStats } from './pageviews/getPageviewStats';
import { getSessionMetrics } from './sessions/getSessionMetrics';
import { getSessionStats } from './sessions/getSessionStats';
import { getWebsiteSessionStats } from './sessions/getWebsiteSessionStats';
import { getWebsiteSessions } from './sessions/getWebsiteSessions';

vi.mock('@/lib/prisma', () => ({ default: {} }));

const id = 'website-1';
const property = {
  propertyName: 'plan',
  dataType: DATA_TYPE.string,
  operator: OPERATORS.equals,
  value: 'pro',
};
const reports = {
  website: (filters: QueryFilters) => getWebsiteStats(id, filters),
  series: (filters: QueryFilters) => getWebsiteStatsSeries(id, filters),
  weekly: (filters: QueryFilters) => getWeeklyTraffic(id, filters),
  pages: (filters: QueryFilters) => getPageviewMetrics(id, { type: 'path' }, filters),
  pageviews: (filters: QueryFilters) => getPageviewStats(id, filters),
  browsers: (filters: QueryFilters) => getSessionMetrics(id, { type: 'browser' }, filters),
  visitors: (filters: QueryFilters) => getSessionStats(id, filters),
  sessions: (filters: QueryFilters) => getWebsiteSessions(id, filters),
  sessionStats: (filters: QueryFilters) => getWebsiteSessionStats(id, filters),
  events: (filters: QueryFilters) => getWebsiteEventStats(id, filters),
  eventSeries: (filters: QueryFilters) => getEventStats(id, {}, filters),
};

// Exercise the actual filter compiler and SQL branches, replacing only database I/O.
let sql: string;
beforeEach(() => {
  sql = '';
  vi.stubEnv('CLICKHOUSE_URL', 'http://localhost:8123');
  vi.spyOn(clickhouse, 'rawQuery').mockImplementation(async query => {
    sql = query;
    return [];
  });
  vi.spyOn(clickhouse, 'pagedRawQuery').mockImplementation(async query => {
    sql = query;
    return {
      data: [],
      count: 0,
      page: 1,
      pageSize: 10,
      orderBy: undefined,
      search: undefined,
      isCapped: false,
    };
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe.each(Object.entries(reports))('%s', (_, run) => {
  test('uses hourly data by default and raw events after a mid-hour reset', async () => {
    await run({});
    expect(sql).toContain('from website_event_stats_hourly');
    await run({ skipHourlyRollup: true });
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  });

  test('an event property alone needs event_id, which the rollup lacks', async () => {
    await run({ eventPropertyFilters: [property] });
    expect(sql).toContain('website_event.event_id');
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  });
});

test.each(['series', 'pageviews', 'visitors', 'eventSeries'] as const)(
  'minute buckets require raw timestamps in %s',
  async name => {
    await reports[name]({ unit: 'minute' });
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  },
);

test('full paths need path and query from the same event, including for bounce exclusion', async () => {
  await getPageviewMetrics(id, { type: 'fullPath' }, { excludeBounce: true });
  expect(sql).toContain('excludeBounce');
  expect(sql).toMatch(/from website_event\b/);
  expect(sql).not.toContain('website_event_stats_hourly');
});

test.each(['events', 'eventSeries'] as const)(
  'custom event rollups cannot apply filters or cohorts in %s',
  async name => {
    const run = reports[name];
    await run({ country: 'eq.US' });
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
    await run({ cohort_path: 'eq./pricing' } as QueryFilters);
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  },
);

// Check the source and the bounce join together, including cases where the
// request has a unit but the report does not group by time.
test.each([
  ['no filters', {}, {}, false],
  ['empty property list', { eventPropertyFilters: [] }, {}, false],
  ['event property', { eventPropertyFilters: [property] }, {}, true],
  ['session property', { sessionPropertyFilters: [property] }, {}, false],
  ['numbered session column', { country1: 'eq.US' }, {}, false],
  ['numbered event column', { path1: 'eq./pricing' }, {}, true],
  ['event type', { eventType: 2 }, {}, false],
  ['cohort subquery', { cohort_path: 'eq./pricing' }, {}, false],
  ['recent reset', { skipHourlyRollup: true }, {}, true],
  ['hourly buckets', {}, { bucketUnit: 'hour' }, false],
  ['minute buckets', {}, { bucketUnit: 'minute' }, true],
  ['totals', { unit: 'minute' }, {}, false],
  ['full path', {}, { pageviewMetric: 'fullPath' }, true],
] as const)('%s uses the same source for bounce exclusion', (_, filters, options, raw) => {
  const { useRawEvents, excludeBounceQuery } = clickhouse.parseFilters(
    { ...filters, excludeBounce: true },
    options,
  );
  expect(useRawEvents).toBe(raw);
  expect(excludeBounceQuery).toContain(
    raw ? 'from website_event\n' : 'from website_event_stats_hourly',
  );
  expect(excludeBounceQuery).toContain(raw ? 'sumIf(1, event_type NOT IN (2, 5))' : 'sum(views)');
  expect(excludeBounceQuery).toContain('countIf(event_type = 2)');
  expect(excludeBounceQuery).not.toContain('event_name');
});

// With a second join, ClickHouse rejects a column name that both sides have.
test.each([
  ['entry', getPageviewMetrics],
  ['exit', getPageviewMetrics],
  ['entry', getPageviewExpandedMetrics],
  ['exit', getPageviewExpandedMetrics],
])('the %s page join has its own column names (%o)', async (type, getMetrics) => {
  await getMetrics(id, { type }, { path: '/pricing', excludeBounce: true });
  const [, join] = sql.match(/JOIN \(select ([\s\S]+?)\s+from website_event/);
  expect(join).toMatch(
    /^visit_id as target_visit_id,\s+arg(Min|Max)\(url_path, created_at\) as target_url_path$/,
  );
  expect(sql).toContain('ON x.target_visit_id = website_event.visit_id');
});
