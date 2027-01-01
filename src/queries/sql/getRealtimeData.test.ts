import { afterEach, expect, test, vi } from 'vitest';
import { getRealtimeData } from './getRealtimeData';
import { getSessionStats } from './sessions/getSessionStats';

const db = vi.hoisted(() => ({
  getDateSQL: () => 'minute',
  parseFilters: () => ({}),
  rawQuery: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({ default: db }));
vi.mock(import('@/lib/clickhouse'), async importOriginal => {
  const { default: clickhouse } = await importOriginal();
  return { default: { ...clickhouse, rawQuery: db.rawQuery } };
});
vi.mock('./getRealtimeActivity', () => ({ getRealtimeActivity: async () => [] }));
vi.mock('./pageviews/getPageviewStats', () => ({ getPageviewStats: async () => minutes }));

const minutes = ['12:00', '12:01', '12:02'].map(x => ({ x, y: 1 }));
const filters = { unit: 'minute' };

afterEach(() => {
  vi.unstubAllEnvs();
  db.rawQuery.mockReset();
});

test.each(['postgresql', 'clickhouse'])(
  '%s counts a returning session once across minutes while keeping every chart point',
  async engine => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('CLICKHOUSE_URL', engine === 'clickhouse' ? 'http://localhost' : '');
    const total = { x: engine === 'clickhouse' ? '' : null, y: '1' };
    db.rawQuery.mockImplementation(async sql =>
      sql.includes('grouping sets') ? [total, ...minutes] : minutes,
    );

    const data = await getRealtimeData('website', filters);

    expect(data.totals).toMatchObject({ visitors: 1, views: 3 });
    expect(data.series.visitors).toEqual(minutes);
    const sql = db.rawQuery.mock.calls[0][0];
    expect(sql).toMatch(/count\(distinct (website_event\.)?session_id\)/);
    expect(sql).toMatch(/grouping sets \(\([xt]\), \(\)\)/);

    // The pageviews API also uses this query and only expects chart points.
    expect(await getSessionStats('website', filters)).toEqual(minutes);
  },
);

test.each(['postgresql', 'clickhouse'])(
  '%s counts events and countries beyond the activity log',
  async engine => {
    vi.stubEnv('DATABASE_URL', 'postgresql://localhost/test');
    vi.stubEnv('CLICKHOUSE_URL', engine === 'clickhouse' ? 'http://localhost' : '');
    const rows = {
      getWebsiteEventStats: [{ events: '150' }],
      getSessionMetrics: [
        { x: 'US', y: '120' },
        { x: 'DE', y: '80' },
      ],
    };
    db.rawQuery.mockImplementation(async (_sql, _params, name) => rows[name] ?? []);

    const data = await getRealtimeData('website', filters);

    expect(data.totals).toMatchObject({ events: 150, countries: 2 });
    expect(data.countries).toEqual({ US: 120, DE: 80 });
    // The hourly rollup cannot return part of an hour.
    expect(db.rawQuery.mock.calls.join()).not.toContain('website_event_stats_hourly');
  },
);
