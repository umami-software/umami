import { afterEach, describe, expect, test, vi } from 'vitest';

async function loadModule({ mode }: { mode: 'prisma' | 'clickhouse' }) {
  vi.resetModules();

  const state = { mode };
  const prismaRawQuery = vi.fn().mockResolvedValue([]);
  const prismaParseFilters = vi.fn().mockReturnValue({
    queryParams: { websiteId: 'website-1' },
    filterQuery: '',
    dateQuery: 'and website_event.created_at between {{startDate}} and {{endDate}}',
    joinSessionQuery: '',
    cohortQuery: '',
    excludeBounceQuery: '',
  });
  const getTimestampDiffSQL = vi.fn().mockReturnValue('ts_diff(first_time, last_time)');
  const clickhouseRawQuery = vi.fn().mockResolvedValue([]);
  const clickhouseParseFilters = vi.fn().mockReturnValue({
    useRawEvents: true,
    queryParams: { websiteId: 'website-1' },
    filterQuery: '',
    dateQuery: 'and created_at between {startDate:DateTime64} and {endDate:DateTime64}',
    cohortQuery: '',
    excludeBounceQuery: '',
  });

  vi.doMock('@/lib/db', () => ({
    CLICKHOUSE: 'clickhouse',
    PRISMA: 'prisma',
    runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
  }));

  vi.doMock('@/lib/prisma', () => ({
    default: {
      rawQuery: prismaRawQuery,
      parseFilters: prismaParseFilters,
      getTimestampDiffSQL,
    },
  }));

  vi.doMock('@/lib/clickhouse', () => ({
    default: {
      rawQuery: clickhouseRawQuery,
      parseFilters: clickhouseParseFilters,
    },
  }));

  const mod = await import('./getBreakdown');

  return {
    getBreakdown: mod.getBreakdown,
    prismaRawQuery,
    clickhouseRawQuery,
  };
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

const dateParams = {
  startDate: new Date('2026-01-01T00:00:00Z'),
  endDate: new Date('2026-01-02T00:00:00Z'),
};

describe('getBreakdown entry field', () => {
  test('joins first non-event pageview on postgres when entry field is requested', async () => {
    const { getBreakdown, prismaRawQuery } = await loadModule({ mode: 'prisma' });

    await getBreakdown('website-1', { ...dateParams, fields: ['entry'] }, {});

    const [query] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('select distinct on (visit_id)');
    expect(query).toContain('url_path as entry_url_path');
    expect(query).toContain('entry_page.entry_url_path as "entry"');
  });

  test('joins argMin entry_url_path on clickhouse when entry field is requested', async () => {
    const { getBreakdown, clickhouseRawQuery } = await loadModule({ mode: 'clickhouse' });

    await getBreakdown('website-1', { ...dateParams, fields: ['entry'] }, {});

    const [query] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('argMin(url_path, created_at) as entry_url_path');
    expect(query).toContain('entry_page.entry_url_path as "entry"');
  });

  test('does not add entry join when entry field is not requested', async () => {
    const { getBreakdown, prismaRawQuery } = await loadModule({ mode: 'prisma' });

    await getBreakdown('website-1', { ...dateParams, fields: ['path'] }, {});

    const [query] = prismaRawQuery.mock.calls[0];
    expect(query).not.toContain('entry_url_path');
    expect(query).toContain('url_path as "path"');
  });
});
