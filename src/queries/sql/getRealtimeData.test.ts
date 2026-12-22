import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getRealtimeData } from './getRealtimeData';

const mocks = vi.hoisted(() => ({
  getRealtimeActivity: vi.fn(),
  getPageviewStats: vi.fn(),
  getSessionStats: vi.fn(),
  rawQuery: vi.fn(),
}));

vi.mock('@/queries/sql/getRealtimeActivity', () => ({
  getRealtimeActivity: mocks.getRealtimeActivity,
}));
vi.mock('@/queries/sql/pageviews/getPageviewStats', () => ({
  getPageviewStats: mocks.getPageviewStats,
}));
vi.mock('@/queries/sql/sessions/getSessionStats', () => ({
  getSessionStats: mocks.getSessionStats,
}));
vi.mock('@/lib/db', () => ({
  PRISMA: 'prisma',
  CLICKHOUSE: 'clickhouse',
  runQuery: (queries: { prisma: () => Promise<unknown> }) => queries.prisma(),
}));
vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: mocks.rawQuery,
    parseFilters: () => ({
      filterQuery: '',
      joinSessionQuery: '',
      cohortQuery: '',
      excludeBounceQuery: '',
      queryParams: {},
    }),
  },
}));
vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: vi.fn(),
    parseFilters: vi.fn(),
  },
}));

describe('getRealtimeData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('uses distinct visitor count instead of summing per-minute session series', async () => {
    mocks.getRealtimeActivity.mockResolvedValue([
      { sessionId: 's1', urlPath: '/a', referrerDomain: '', country: 'US', eventName: null },
      { sessionId: 's1', urlPath: '/b', referrerDomain: '', country: 'US', eventName: null },
      { sessionId: 's1', urlPath: '/c', referrerDomain: '', country: 'US', eventName: null },
    ]);
    mocks.getPageviewStats.mockResolvedValue([
      { x: '2026-12-16T15:11:00Z', y: 1 },
      { x: '2026-12-16T15:13:00Z', y: 1 },
      { x: '2026-12-16T15:14:00Z', y: 1 },
    ]);
    mocks.getSessionStats.mockResolvedValue([
      { x: '2026-12-16T15:11:00Z', y: 1 },
      { x: '2026-12-16T15:13:00Z', y: 1 },
      { x: '2026-12-16T15:14:00Z', y: 1 },
    ]);
    mocks.rawQuery.mockResolvedValue([{ visitors: 1 }]);

    const data = await getRealtimeData('site-1', {
      startDate: new Date('2026-12-16T15:00:00Z'),
      endDate: new Date('2026-12-16T15:30:00Z'),
    });

    expect(data.totals.views).toBe(3);
    expect(data.totals.visitors).toBe(1);
    expect(mocks.rawQuery).toHaveBeenCalledTimes(1);
    expect(mocks.rawQuery.mock.calls[0]?.[0]).toContain('count(distinct website_event.session_id)');
  });

  it('does not cap visitors by the 100-row activity window', async () => {
    mocks.getRealtimeActivity.mockResolvedValue([
      { sessionId: 's1', urlPath: '/a', referrerDomain: '', country: 'US', eventName: null },
    ]);
    mocks.getPageviewStats.mockResolvedValue([{ x: '2026-12-16T15:11:00Z', y: 150 }]);
    mocks.getSessionStats.mockResolvedValue([
      { x: '2026-12-16T15:11:00Z', y: 60 },
      { x: '2026-12-16T15:12:00Z', y: 55 },
    ]);
    mocks.rawQuery.mockResolvedValue([{ visitors: '82' }]);

    const data = await getRealtimeData('site-1', {
      startDate: new Date('2026-12-16T15:00:00Z'),
      endDate: new Date('2026-12-16T15:30:00Z'),
    });

    expect(data.totals.visitors).toBe(82);
  });
});
