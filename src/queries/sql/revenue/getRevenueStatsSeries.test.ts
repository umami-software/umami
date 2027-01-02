import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getRevenueStatsSeries } from './getRevenueStatsSeries';

const { rawQueryMock, parseFiltersMock, getDateSQLMock, db } = vi.hoisted(() => ({
  rawQueryMock: vi.fn(),
  parseFiltersMock: vi.fn(),
  getDateSQLMock: vi.fn(),
  db: { mode: 'prisma' },
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[db.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: rawQueryMock,
    parseFilters: parseFiltersMock,
    getDateSQL: getDateSQLMock,
  },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: rawQueryMock,
    parseFilters: parseFiltersMock,
    getDateSQL: getDateSQLMock,
  },
}));

const parameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T23:59:59.999Z'),
  currency: 'EUR',
  unit: 'day',
  timezone: 'Asia/Tokyo',
};

beforeEach(() => {
  rawQueryMock.mockReset().mockResolvedValue([]);
  parseFiltersMock.mockReset().mockReturnValue({
    queryParams: { currency: 'EUR' },
    filterQuery: 'and request_filter',
    cohortQuery: 'join cohort_filter',
    joinSessionQuery: 'join session_filter',
    dateQuery: 'and date_filter',
  });
  getDateSQLMock
    .mockReset()
    .mockImplementation((column, unit, timezone) => `bucket(${column}, ${unit}, ${timezone})`);
});

async function getQuery() {
  await getRevenueStatsSeries('website-1', parameters, { path: 'eq./promo' });

  return rawQueryMock.mock.calls[0][0].replace(/\s+/g, ' ');
}

function getCte(query: string, name: string) {
  const start = query.indexOf(`${name} as (`);
  const rest = query.slice(start);

  expect(start).toBeGreaterThan(-1);

  return rest.slice(0, rest.search(/\) ?,|\) select revenue_buckets/));
}

describe.each(['prisma', 'clickhouse'])('getRevenueStatsSeries on %s', mode => {
  beforeEach(() => {
    db.mode = mode;
  });

  test('calculates averages from each bucket, and reads database strings as numbers', async () => {
    // Day 1: 100 + 50 over 2 orders and 3 sessions. Day 2: only a refund of 40.
    rawQueryMock.mockResolvedValue([
      { x: 'day-1', sum: '150.00', count: '2', unique_count: '1', total_sessions: '3' },
      { x: 'day-2', sum: '-40.00', count: '0', unique_count: '1', total_sessions: '2' },
    ]);

    expect(await getRevenueStatsSeries('website-1', parameters, {})).toEqual([
      { x: 'day-1', sum: 150, count: 2, average: 75, unique_count: 1, total_sessions: 3, arpu: 50 },
      { x: 'day-2', sum: -40, count: 0, average: 0, unique_count: 1, total_sessions: 2, arpu: -20 },
    ]);
  });

  test('returns an ARPU of 0 when a bucket has revenue but no tracked sessions', async () => {
    rawQueryMock.mockResolvedValue([
      { x: 'day-1', sum: 30, count: 1, unique_count: 1, total_sessions: 0 },
    ]);

    const [row] = await getRevenueStatsSeries('website-1', parameters, {});

    expect(row).toMatchObject({ average: 30, arpu: 0 });
  });

  test('buckets revenue and sessions by the report unit and timezone', async () => {
    const query = await getQuery();
    const event = 'bucket(website_event.created_at, day, Asia/Tokyo)';
    const revenue = `bucket(${mode === 'prisma' ? 'revenue' : 'website_revenue'}.created_at, day, Asia/Tokyo)`;

    expect(getCte(query, 'session_buckets')).toContain(event);
    expect(getCte(query, 'revenue_buckets')).toContain(revenue);
  });

  test('selects sessions with the request filters, then counts them in every active bucket', async () => {
    const query = await getQuery();

    expect(getCte(query, 'filtered_sessions')).toContain('join cohort_filter');
    expect(getCte(query, 'filtered_sessions')).toContain('and date_filter and request_filter');
    // Filtering again here would drop a session from the day it bought on, if it landed the day before.
    expect(getCte(query, 'session_buckets')).not.toContain('request_filter');
    expect(getCte(query, 'session_buckets')).toContain('filtered_sessions');
    expect(getCte(query, 'session_buckets')).toContain('event_type != 5');
  });

  test('limits revenue to the currency and date range, and counts orders and customers', async () => {
    const query = await getQuery();
    const revenue = getCte(query, 'revenue_buckets');

    expect(revenue).toMatch(/upper\((revenue\.)?currency\) = /);
    expect(revenue).toMatch(/created_at between .*startDate.* and .*endDate/);
    expect(revenue).toContain('revenue > 0');
    expect(revenue).toMatch(/(count\(distinct |uniqExact\()(website_)?revenue\.session_id\)/);
    expect(parseFiltersMock).toHaveBeenCalledWith(
      expect.objectContaining({ websiteId: 'website-1', currency: 'EUR', path: 'eq./promo' }),
    );
  });
});

test('ClickHouse keeps imported revenue but leaves imported-only sessions out of ARPU', async () => {
  db.mode = 'clickhouse';

  const query = await getQuery();

  expect(getCte(query, 'revenue_buckets')).toMatch(
    /\(event_name in \('stripe:payment'.* or session_id in \(select session_id from filtered_sessions/,
  );
  expect(getCte(query, 'session_buckets')).toContain("not event_name in ('stripe:payment'");
  expect(query).toContain('from filtered_sessions where tracked_events > 0');
});
