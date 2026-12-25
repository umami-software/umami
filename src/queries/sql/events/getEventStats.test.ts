import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import clickhouse from '@/lib/clickhouse';
import prisma from '@/lib/prisma';
import { getEventStats } from './getEventStats';

const { state } = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

const baseFilters = {
  startDate: new Date('2026-05-01T00:00:00.000Z'),
  endDate: new Date('2026-05-07T23:59:59.999Z'),
  unit: 'day',
  timezone: 'UTC',
};

const normalize = (sql: string) => sql.replace(/\s+/g, ' ').trim();

let prismaRawQuery: ReturnType<typeof vi.spyOn>;
let clickhouseRawQuery: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  state.mode = 'prisma';
  prismaRawQuery = vi.spyOn(prisma, 'rawQuery').mockResolvedValue([]);
  clickhouseRawQuery = vi.spyOn(clickhouse, 'rawQuery').mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('getEventStats (postgres)', () => {
  test('ranks top events after applying filters, joins and cohorts', async () => {
    await getEventStats('website-1', { limit: 50 }, {
      ...baseFilters,
      event: 'eq.purchase',
      country: 'eq.FR',
      cohort_path: 'eq./pricing',
      cohort_startDate: baseFilters.startDate,
      cohort_endDate: baseFilters.endDate,
    } as any);

    const [rawSql, params] = prismaRawQuery.mock.calls[0];
    const sql = normalize(rawSql);

    expect(sql).toContain('inner join session');
    expect(sql).toContain('website_event.event_name = ANY({{event}})');
    expect(sql).toContain('session.country = ANY({{country}})');
    expect(sql).toContain('on cohort.session_id = website_event.session_id');
    // Limit must be computed over the filtered series, not an unfiltered sitewide subquery.
    expect(sql).not.toMatch(/and event_name in\s*\(/i);
    expect(sql).toContain('sum(y) over (partition by x) as total');
    expect(sql).toContain('dense_rank() over (order by total desc, x) as rnk');
    expect(sql).toContain('where rnk <= 50');
    expect(sql).toMatch(/order by t$/);
    expect(params).toMatchObject({ websiteId: 'website-1', event: ['purchase'], country: ['FR'] });
  });

  test('accepts a numeric string limit', async () => {
    await getEventStats('website-1', { limit: '20' }, baseFilters);

    const sql = normalize(prismaRawQuery.mock.calls[0][0]);

    expect(sql).toContain('where rnk <= 20');
  });

  test('omits ranking wrapper when limit is omitted or non-positive', async () => {
    await getEventStats('website-1', {}, baseFilters);
    expect(normalize(prismaRawQuery.mock.calls[0][0])).not.toContain('dense_rank');
    expect(normalize(prismaRawQuery.mock.calls[0][0])).not.toMatch(/\blimit\b/i);

    await getEventStats('website-1', { limit: 0 }, baseFilters);
    expect(normalize(prismaRawQuery.mock.calls[1][0])).not.toContain('dense_rank');
    expect(normalize(prismaRawQuery.mock.calls[1][0])).not.toMatch(/\blimit\b/i);

    await getEventStats('website-1', { limit: -5 }, baseFilters);
    expect(normalize(prismaRawQuery.mock.calls[2][0])).not.toContain('dense_rank');
    expect(normalize(prismaRawQuery.mock.calls[2][0])).not.toMatch(/\blimit\b/i);
  });
});

describe('getEventStats (clickhouse)', () => {
  beforeEach(() => {
    state.mode = 'clickhouse';
  });

  test('applies limit after arrayJoin on the hourly rollup instead of filtering Array(String) in WHERE', async () => {
    await getEventStats('website-1', { limit: 50 }, baseFilters);

    const sql = normalize(clickhouseRawQuery.mock.calls[0][0]);

    expect(sql).toContain('from website_event_stats_hourly website_event');
    expect(sql).not.toMatch(/from website_event\b/);
    expect(sql).not.toMatch(/and event_name in\s*\(/i);
    expect(sql).toContain('select arrayJoin(event_name) as event_name, created_at');
    expect(sql).toContain('sum(y) over (partition by x) as total');
    expect(sql).toContain('dense_rank() over (order by total desc, x) as rnk');
    expect(sql).toContain('where rnk <= 50');
    expect(sql).toMatch(/order by t$/);
  });

  test('ranks top events after applying filters and cohorts on raw events', async () => {
    await getEventStats('website-1', { limit: 20 }, {
      ...baseFilters,
      path: 'eq./checkout',
      country: 'eq.DE',
      cohort_path: 'eq./pricing',
      cohort_startDate: baseFilters.startDate,
      cohort_endDate: baseFilters.endDate,
    } as any);

    const [rawSql, params] = clickhouseRawQuery.mock.calls[0];
    const sql = normalize(rawSql);

    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
    expect(sql).toContain('url_path IN {path:Array(String)}');
    expect(sql).toContain('country IN {country:Array(String)}');
    expect(sql).toContain('on cohort.cohort_session_id = website_event.session_id');
    // Limit must not scan unfiltered website_event separately.
    expect(sql).not.toMatch(/and event_name in\s*\(/i);
    expect(sql).toContain('dense_rank() over (order by total desc, x) as rnk');
    expect(sql).toContain('where rnk <= 20');
    expect(params).toMatchObject({ websiteId: 'website-1', path: ['/checkout'], country: ['DE'] });
  });

  test('omits ranking wrapper when limit is omitted', async () => {
    await getEventStats('website-1', {}, baseFilters);

    const sql = normalize(clickhouseRawQuery.mock.calls[0][0]);

    expect(sql).toContain('from website_event_stats_hourly website_event');
    expect(sql).not.toContain('dense_rank');
  });
});
