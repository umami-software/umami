import { renderHook } from '@testing-library/react';
import { fromZonedTime } from 'date-fns-tz';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { useWebsiteSessionStatsQuery } from '@/components/hooks/queries/useWebsiteSessionStatsQuery';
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

async function runSessionStatsRequest(dateParams: {
  startAt: number;
  endAt: number;
  timezone: string;
}) {
  hookMocks.dateParams = { unit: 'hour', ...dateParams };
  renderHook(() => useWebsiteSessionStatsQuery(websiteId));

  const options = hookMocks.query.mock.lastCall[0];
  await options.queryFn();

  const [path, params] = hookMocks.get.mock.lastCall as [string, Record<string, unknown>];
  const url = new URL(`http://localhost/api${path}`);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) {
      url.searchParams.set(key, String(value));
    }
  }

  let sql = '';
  vi.spyOn(clickhouse, 'rawQuery').mockImplementation(async query => {
    sql = query;
    return [{ pageviews: 0, visitors: 0, visits: 0, countries: 0, events: 0 }];
  });

  const response = await GET(new Request(url), {
    params: Promise.resolve({ websiteId }),
  });

  return { params, response, sql };
}

describe('dashboard sessions stats request path (ClickHouse rollup routing)', () => {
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

  test('preserves timezone through sessions/stats schema for custom sub-hour ranges', async () => {
    const startAt = +fromZonedTime('2026-12-20 05:42:00', 'Asia/Calcutta');
    const endAt = +fromZonedTime('2026-12-20 17:17:00', 'Asia/Calcutta');

    const { params, response, sql } = await runSessionStatsRequest({
      startAt,
      endAt,
      timezone: 'Asia/Calcutta',
    });

    expect(params.timezone).toBe('Asia/Calcutta');
    expect(response.status).toBe(200);
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  });

  test('preserves timezone through sessions/stats schema for Australia/Lord_Howe DST crossing', async () => {
    const { response, sql } = await runSessionStatsRequest({
      startAt: +new Date('2026-04-04T13:00:00.000Z'),
      endAt: +new Date('2026-04-04T20:42:00.000Z'),
      timezone: 'Australia/Lord_Howe',
    });

    expect(response.status).toBe(200);
    expect(sql).toMatch(/from website_event\b/);
    expect(sql).not.toContain('website_event_stats_hourly');
  });

  test('keeps using the hourly rollup for whole-hour timezones', async () => {
    const { response, sql } = await runSessionStatsRequest({
      startAt: +new Date('2026-12-20T00:00:00.000Z'),
      endAt: +new Date('2026-12-20T23:59:59.999Z'),
      timezone: 'UTC',
    });

    expect(response.status).toBe(200);
    expect(sql).toContain('from website_event_stats_hourly');
  });
});
