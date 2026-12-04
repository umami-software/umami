import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getSessionReplays } from './getSessionReplays';

const { prismaPagedRawQueryMock, clickhousePagedRawQueryMock, parseFiltersMock, db } = vi.hoisted(
  () => ({
    prismaPagedRawQueryMock: vi.fn(),
    clickhousePagedRawQueryMock: vi.fn(),
    parseFiltersMock: vi.fn(),
    db: { current: 'prisma' },
  }),
);

vi.mock('@/lib/prisma', () => ({
  default: { pagedRawQuery: prismaPagedRawQueryMock, parseFilters: parseFiltersMock },
}));
vi.mock('@/lib/clickhouse', () => ({
  default: { pagedRawQuery: clickhousePagedRawQueryMock, parseFilters: parseFiltersMock },
}));
vi.mock('@/lib/db', () => ({
  PRISMA: 'prisma',
  CLICKHOUSE: 'clickhouse',
  runQuery: (queries: Record<string, () => unknown>) => queries[db.current](),
}));

const filters = { startDate: new Date('2026-11-01'), endDate: new Date('2026-11-30') } as any;

describe('getSessionReplays', () => {
  beforeEach(() => {
    db.current = 'prisma';
    prismaPagedRawQueryMock.mockReset().mockResolvedValue({ data: [], count: 0 });
    clickhousePagedRawQueryMock.mockReset().mockResolvedValue({ data: [], count: 0 });
    parseFiltersMock.mockReset().mockReturnValue({
      filterQuery: '',
      cohortQuery: '',
      joinSessionQuery: '',
      queryParams: { websiteId: 'website-1' },
    });
  });

  describe('relational', () => {
    test('selects the first pageview path of the visit as entryPath', async () => {
      await getSessionReplays('website-1', filters);

      const sql: string = prismaPagedRawQueryMock.mock.calls[0][0];

      expect(sql).toContain('as "entryPath"');
      expect(sql).toMatch(/website_event\.visit_id = sr\.visit_id/);
      expect(sql).toMatch(/website_event\.event_type = 1/);
      expect(sql).toMatch(/order by website_event\.created_at asc\s+limit 1/);
    });

    test('scopes the entry page lookup to the replay website', async () => {
      await getSessionReplays('website-1', filters);

      const sql: string = prismaPagedRawQueryMock.mock.calls[0][0];

      expect(sql).toMatch(/website_event\.website_id = sr\.website_id/);
    });
  });

  describe('clickhouse', () => {
    beforeEach(() => {
      db.current = 'clickhouse';
    });

    test('joins the earliest pageview path per visit as entryPath', async () => {
      await getSessionReplays('website-1', filters);

      const sql: string = clickhousePagedRawQueryMock.mock.calls[0][0];

      expect(sql).toContain('argMin(url_path, created_at) as entry_path');
      expect(sql).toMatch(/event_type = 1/);
      expect(sql).toMatch(/left join \(/);
      expect(sql).toMatch(/entry_page\.visit_id = session_replay\.visit_id/);
      expect(sql).toContain('as entryPath');
    });

    test('looks back one day before the date range for the entry pageview', async () => {
      await getSessionReplays('website-1', filters);

      const sql: string = clickhousePagedRawQueryMock.mock.calls[0][0];
      const entrySubquery = sql.slice(sql.indexOf('argMin(url_path'), sql.indexOf(') entry_page'));
      const pageviewFilter = entrySubquery.slice(0, entrySubquery.indexOf('visit_id in ('));

      expect(pageviewFilter).toContain('website_id = {websiteId:UUID}');
      expect(pageviewFilter).toContain('created_at >= {startDate:DateTime64} - interval 1 day');
      expect(pageviewFilter).not.toContain('between {startDate:DateTime64}');
    });

    test('limits the entry page lookup to visits with a replay in the date range', async () => {
      await getSessionReplays('website-1', filters);

      const sql: string = clickhousePagedRawQueryMock.mock.calls[0][0];
      const entrySubquery = sql.slice(sql.indexOf('argMin(url_path'), sql.indexOf(') entry_page'));
      const replayedVisits = entrySubquery.slice(entrySubquery.indexOf('visit_id in ('));

      expect(replayedVisits).toContain('from session_replay');
      expect(replayedVisits).toContain('website_id = {websiteId:UUID}');
      expect(replayedVisits).toContain(
        'created_at between {startDate:DateTime64} and {endDate:DateTime64}',
      );
    });
  });
});
