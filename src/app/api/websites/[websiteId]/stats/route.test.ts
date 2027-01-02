import { renderHook } from '@testing-library/react';
import { fromZonedTime } from 'date-fns-tz';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useWebsiteStatsQuery } from '@/components/hooks/queries/useWebsiteStatsQuery';
import { checkAuth } from '@/lib/auth';
import clickhouse from '@/lib/clickhouse';
import { fetchWebsite } from '@/lib/load';
import { canViewWebsiteSection } from '@/permissions';
import { GET } from './route';

const hookMocks = vi.hoisted(() => ({
  get: vi.fn(),
  query: vi.fn((options: any) => options),
  dateParams: {
    startAt: 0,
    endAt: 0,
    timezone: 'UTC',
    unit: 'hour',
  },
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({ get: hookMocks.get, useQuery: hookMocks.query }),
}));
vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => hookMocks.dateParams,
}));
vi.mock('@/components/hooks/useFilterParameters', () => ({
  useFilterParameters: () => ({}),
}));
vi.mock('@/components/hooks/useModified', () => ({
  useModified: () => ({ modified: 1 }),
}));
vi.mock('@/components/hooks/useTimezone', () => ({
  useTimezone: () => ({ toUtc: (date: Date) => date }),
}));
vi.mock('@/lib/auth', () => ({ checkAuth: vi.fn() }));
vi.mock('@/lib/load', () => ({ fetchAccount: vi.fn(), fetchWebsite: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ default: {} }));
vi.mock('@/permissions', () => ({ canViewWebsiteSection: vi.fn() }));
vi.mock('@/queries/prisma', () => ({ getWebsiteSegment: vi.fn() }));

const websiteId = '00000000-0000-0000-0000-000000000001';

// Run the actual dashboard hook -> HTTP request -> route schema -> getQueryFilters ->
// getWebsiteStats -> ClickHouse SQL path, mocking only auth, website lookup, and DB I/O.
async function runDashboardStatsRequest(dateParams: {
  startAt: number;
  endAt: number;
  timezone: string;
  unit?: string;
}) {
  hookMocks.dateParams = { unit: 'hour', ...dateParams };
  renderHook(() => useWebsiteStatsQuery({ websiteId }));

  const options = hookMocks.query.mock.lastCall[0];
  await options.queryFn();

  const [path, params] = hookMocks.get.mock.lastCall as [string, Record<string, unknown>];
  const url = new URL(`http://localhost/api${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  const queries: string[] = [];
  vi.spyOn(clickhouse, 'rawQuery').mockImplementation(async sql => {
    queries.push(sql);
    return [{ pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0 }];
  });

  const response = await GET(new Request(url), {
    params: Promise.resolve({ websiteId }),
  });

  return { params, response, queries };
}

describe('dashboard stats request path (ClickHouse rollup routing)', () => {
  beforeEach(() => {
    vi.stubEnv('CLICKHOUSE_URL', 'http://localhost:8123');
    hookMocks.get.mockReset();
    hookMocks.query.mockClear();
    vi.mocked(checkAuth).mockResolvedValue({ user: { id: 'user-1' } } as any);
    vi.mocked(canViewWebsiteSection).mockResolvedValue(true);
    vi.mocked(fetchWebsite).mockResolvedValue({ id: websiteId, resetAt: null } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  test('passes timezone for India custom non-quarter-hour ranges so stats match charts', async () => {
    const startAt = +fromZonedTime('2026-12-20 05:42:00', 'Asia/Calcutta');
    const endAt = +fromZonedTime('2026-12-20 17:17:00', 'Asia/Calcutta');

    const { params, response, queries } = await runDashboardStatsRequest({
      startAt,
      endAt,
      timezone: 'Asia/Calcutta',
    });

    expect(params.timezone).toBe('Asia/Calcutta');
    expect(response.status).toBe(200);
    expect(queries).toHaveLength(2);
    for (const sql of queries) {
      expect(sql).toMatch(/from website_event\b/);
      expect(sql).not.toContain('website_event_stats_hourly');
    }
  });

  test('passes timezone for Australia/Lord_Howe DST fall-back ranges so stats match charts', async () => {
    const startAt = +new Date('2026-04-04T13:00:00.000Z');
    const endAt = +new Date('2026-04-04T20:42:00.000Z');

    const { params, response, queries } = await runDashboardStatsRequest({
      startAt,
      endAt,
      timezone: 'Australia/Lord_Howe',
    });

    expect(params.timezone).toBe('Australia/Lord_Howe');
    expect(response.status).toBe(200);
    expect(queries).toHaveLength(2);
    expect(queries[0]).toMatch(/from website_event\b/);
    expect(queries[0]).not.toContain('website_event_stats_hourly');
  });

  test('keeps using the hourly rollup for whole-hour timezones on the dashboard stats path', async () => {
    const startAt = +fromZonedTime('2026-12-20 00:00:00', 'America/New_York');
    const endAt = +fromZonedTime('2026-12-20 23:59:59.999', 'America/New_York');

    const { params, response, queries } = await runDashboardStatsRequest({
      startAt,
      endAt,
      timezone: 'America/New_York',
    });

    expect(params.timezone).toBe('America/New_York');
    expect(response.status).toBe(200);
    expect(queries).toHaveLength(2);
    for (const sql of queries) {
      expect(sql).toContain('from website_event_stats_hourly');
    }
  });
});
