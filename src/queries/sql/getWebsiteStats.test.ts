import { afterEach, describe, expect, test, vi } from 'vitest';
import clickhouse from '@/lib/clickhouse';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { getWebsiteStats } from './getWebsiteStats';
import { getWebsiteStatsSeries } from './getWebsiteStatsSeries';

// Prisma initializes its adapter when imported. No query reaches a database.
vi.hoisted(() => vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test'));

const range = {
  startDate: new Date('2026-01-01T00:00:00Z'),
  endDate: new Date('2026-01-02T00:00:00Z'),
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe.each(['postgres', 'clickhouse'] as const)('%s website visits', db => {
  async function query(filters: QueryFilters, series = false) {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('CLICKHOUSE_URL', db === 'clickhouse' ? 'http://localhost:8123' : '');
    const adapter = db === 'postgres' ? prisma : clickhouse;
    const raw = vi.spyOn(adapter, 'rawQuery').mockResolvedValue([]);
    await (series ? getWebsiteStatsSeries : getWebsiteStats)('website-1', { ...range, ...filters });
    return raw.mock.calls.at(-1)[0];
  }

  test.each([false, true])('measures filtered visits in one scan (series=%s)', async series => {
    const sql = await query({ path: '/pricing' }, series);
    expect(sql.match(/from website_event\b/g)).toHaveLength(1);
    expect(sql).toContain('url_path');
    expect(sql).toContain('event_type != 5');
    expect(sql).toContain('event_type NOT IN (2, 5)');
    expect(sql).toContain('event_type = 2');
    expect(sql).toContain('view_count = 1 and custom_events = 0');
    expect(sql).toMatch(/min\((website_event\.)?created_at\) as first_time/);
    expect(sql).toMatch(/max\((website_event\.)?created_at\) as last_time/);
    expect(sql).toMatch(/having .+ > 0/);
  });

  test('excludes whole-visit bounces before filtering views', async () => {
    const sql = await query({ path: '/pricing', excludeBounce: true });
    expect(sql).toContain('0 as "bounces"');
    expect(sql).toContain(') excludeBounce');
    expect(sql.indexOf(') excludeBounce')).toBeLessThan(sql.indexOf('url_path'));
  });

  test('bounce exclusion respects open-ended date ranges', async () => {
    const adapter = db === 'postgres' ? prisma : clickhouse;
    const { dateQuery, excludeBounceQuery } = adapter.parseFilters({
      startDate: range.startDate,
      excludeBounce: true,
    });
    expect(dateQuery).toContain('created_at >=');
    expect(excludeBounceQuery).toContain(dateQuery);
    expect(excludeBounceQuery).not.toContain('endDate');
    if (db === 'postgres') expect(excludeBounceQuery).toContain('{{websiteId::uuid}}');
  });

  test('binds referrer values that start with a property operator prefix as literals', async () => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('CLICKHOUSE_URL', db === 'clickhouse' ? 'http://localhost:8123' : '');
    const adapter = db === 'postgres' ? prisma : clickhouse;
    const raw = vi.spyOn(adapter, 'rawQuery').mockResolvedValue([]);
    await getWebsiteStats('website-1', { ...range, referrer: 't.co' });
    const [sql, params] = raw.mock.calls.at(-1);
    expect(sql).toContain('referrer_domain');
    expect(params.referrer).toEqual(['t.co']);
  });
});

test('the hourly report uses the original event times and summed views', async () => {
  vi.stubEnv('CLICKHOUSE_URL', 'http://localhost:8123');
  const raw = vi.spyOn(clickhouse, 'rawQuery').mockResolvedValue([]);
  await getWebsiteStats('website-1', range);
  const [sql] = raw.mock.calls[0];
  expect(sql).toContain('sum(views)');
  expect(sql).toContain('min(min_time)');
  expect(sql).toContain('max(max_time)');
  expect(sql).toContain('having view_count > 0');
});
