import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getValues } from './getValues';

const { state, prismaRawQuery, clickhouseRawQuery } = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaRawQuery: vi.fn(),
  clickhouseRawQuery: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: prismaRawQuery,
  },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: clickhouseRawQuery,
  },
}));

const filters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
};

beforeEach(() => {
  prismaRawQuery.mockReset().mockResolvedValue([]);
  clickhouseRawQuery.mockReset().mockResolvedValue([]);
});

// ClickHouse does a literal case-insensitive substring match; Postgres must return the same rows.
describe('getValues postgres branch', () => {
  beforeEach(() => {
    state.mode = 'prisma';
  });

  test('single search term is a literal substring match', async () => {
    await getValues('website-1', 'url_path', { ...filters, search: 'my_page%' });

    const [query, params] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('and url_path ilike {{search}}');
    expect(params.search).toBe('%my\\_page\\%%');
  });

  // Filter dropdowns load their initial choices with no search term.
  test.each(['url_path', 'browser'])('loads %s choices without a search term', async column => {
    await expect(getValues('website-1', column, filters)).resolves.toEqual([]);

    expect(prismaRawQuery.mock.calls[0][1].search).toBe('%%');
  });

  test('plain single search term is unchanged', async () => {
    await getValues('website-1', 'url_path', { ...filters, search: 'blog' });

    expect(prismaRawQuery.mock.calls[0][1].search).toBe('%blog%');
  });

  // search arrives already URL-decoded; decoding it again threw on a lone %.
  test('a lone % is searched literally instead of throwing', async () => {
    await getValues('website-1', 'url_path', { ...filters, search: '50%' });

    expect(prismaRawQuery.mock.calls[0][1].search).toBe('%50\\%%');
  });

  test('empty terms do not turn a search into a match for every row', async () => {
    await getValues('website-1', 'browser', { ...filters, search: ',Chrome,,' });
    const [sql, params] = prismaRawQuery.mock.calls[0];
    expect(sql).toContain('and browser ilike {{search}}');
    expect(params.search).toBe('%Chrome%');
  });

  // Multi-term values used to be passed without %, turning substring search into exact match.
  test('multiple search terms are each a literal substring match', async () => {
    await getValues('website-1', 'browser', { ...filters, search: 'chro,fire_' });

    const [query, params] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('AND (browser ilike {{search0}} OR browser ilike {{search1}})');
    expect(params).toMatchObject({ search0: '%chro%', search1: '%fire\\_%' });
  });

  test('entry selects per-visit first non-event pageview without search', async () => {
    await getValues('website-1', 'entry', filters);

    const [query] = prismaRawQuery.mock.calls[0];
    expect(query).toContain('select distinct on (visit_id)');
    expect(query).toContain('and event_type NOT IN (2, 5)');
    expect(query).toContain('order by visit_id, created_at asc');
    expect(query).not.toMatch(/\bwhere\s+and\b/i);
  });

  test('entry applies single and multi-term search against entry_page.url_path', async () => {
    await getValues('website-1', 'entry', { ...filters, search: 'my_page%' });

    const [singleQuery, singleParams] = prismaRawQuery.mock.calls[0];
    expect(singleQuery).toContain('where entry_page.url_path ilike {{search}}');
    expect(singleParams.search).toBe('%my\\_page\\%%');

    await getValues('website-1', 'entry', { ...filters, search: 'blog,docs' });

    const [multiQuery, multiParams] = prismaRawQuery.mock.calls[1];
    expect(multiQuery).toContain(
      'where (entry_page.url_path ilike {{search0}} OR entry_page.url_path ilike {{search1}})',
    );
    expect(multiParams).toMatchObject({ search0: '%blog%', search1: '%docs%' });
  });
});

describe('getValues clickhouse branch', () => {
  beforeEach(() => {
    state.mode = 'clickhouse';
  });

  test('search terms are passed through unchanged for positionCaseInsensitive', async () => {
    await getValues('website-1', 'browser', { ...filters, search: 'chro,fire_' });

    const [query, params] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('positionCaseInsensitive(browser, {search0:String}) > 0');
    expect(params).toMatchObject({ search0: 'chro', search1: 'fire_' });
  });

  test('a lone % is passed through instead of throwing', async () => {
    await getValues('website-1', 'url_path', { ...filters, search: '50%' });

    expect(clickhouseRawQuery.mock.calls[0][1].search).toBe('50%');
  });

  test('entry selects per-visit argMin non-event pageview without search', async () => {
    await getValues('website-1', 'entry', filters);

    const [query] = clickhouseRawQuery.mock.calls[0];
    expect(query).toContain('argMin(url_path, created_at) as entry_url_path');
    expect(query).toContain('and event_type NOT IN (2, 5)');
    expect(query).toContain('group by visit_id');
    expect(query).not.toMatch(/\bwhere\s+and\b/i);
  });

  test('entry applies single and multi-term search against entry_url_path', async () => {
    await getValues('website-1', 'entry', { ...filters, search: 'blog' });

    const [singleQuery, singleParams] = clickhouseRawQuery.mock.calls[0];
    expect(singleQuery).toContain(
      'where positionCaseInsensitive(entry_url_path, {search:String}) > 0',
    );
    expect(singleParams.search).toBe('blog');

    await getValues('website-1', 'entry', { ...filters, search: 'blog,docs' });

    const [multiQuery, multiParams] = clickhouseRawQuery.mock.calls[1];
    expect(multiQuery).toContain(
      'where (positionCaseInsensitive(entry_url_path, {search0:String}) > 0 OR positionCaseInsensitive(entry_url_path, {search1:String}) > 0)',
    );
    expect(multiParams).toMatchObject({ search0: 'blog', search1: 'docs' });
  });
});
