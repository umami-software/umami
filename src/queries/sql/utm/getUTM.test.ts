import { beforeEach, describe, expect, test, vi } from 'vitest';
import { EVENT_TYPE } from '@/lib/constants';
import { getUTM } from './getUTM';

const { state, prismaMock, clickhouseMock } = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaMock: { rawQuery: vi.fn(), parseFilters: vi.fn() },
  clickhouseMock: { rawQuery: vi.fn(), parseFilters: vi.fn() },
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({ default: prismaMock }));
vi.mock('@/lib/clickhouse', () => ({ default: clickhouseMock }));

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: 'and website_event.country = ANY({{country}})',
  joinSessionQuery: 'inner join session on session.session_id = website_event.session_id',
  cohortQuery: 'join (select 1) cohort',
};

const parameters = {
  column: 'utm_source',
  startDate: new Date('2026-05-01T00:00:00.000Z'),
  endDate: new Date('2026-05-31T23:59:59.999Z'),
};

const normalize = (sql: string) => sql.replace(/\s+/g, ' ');

beforeEach(() => {
  for (const mock of [prismaMock, clickhouseMock]) {
    mock.rawQuery.mockReset().mockResolvedValue([]);
    mock.parseFilters.mockReset().mockReturnValue(parseFiltersResult);
  }
});

describe.each([
  [
    'prisma',
    prismaMock,
    'website_event.utm_source',
    "coalesce(website_event.utm_source, '') != ''",
  ],
  ['clickhouse', clickhouseMock, 'utm_source', "utm_source != ''"],
] as const)('getUTM %s branch', (mode, mock, column, notEmpty) => {
  beforeEach(() => {
    state.mode = mode;
  });

  test('counts pageviews only, with the request filters and date range', async () => {
    await getUTM('website-1', parameters, { country: 'US' });

    expect(mock.parseFilters).toHaveBeenCalledWith({
      country: 'US',
      websiteId: 'website-1',
      startDate: parameters.startDate,
      endDate: parameters.endDate,
      eventType: EVENT_TYPE.pageView,
    });
    expect(mock.rawQuery.mock.calls[0][0]).toContain(parseFiltersResult.filterQuery);
    expect(mock.rawQuery.mock.calls[0][0]).toContain(parseFiltersResult.cohortQuery);
    expect(mock.rawQuery.mock.calls[0][1]).toBe(parseFiltersResult.queryParams);
  });

  test('does not let a caller filter override the pageview event type', async () => {
    await getUTM('website-1', parameters, { eventType: EVENT_TYPE.customEvent } as any);

    expect(mock.parseFilters.mock.calls[0][0].eventType).toBe(EVENT_TYPE.pageView);
  });

  test('groups by the requested UTM column and skips empty values', async () => {
    await getUTM('website-1', { ...parameters, column: 'utm_campaign' }, {});

    const sql = normalize(mock.rawQuery.mock.calls[0][0]);

    expect(sql).toContain(`select ${column.replace('utm_source', 'utm_campaign')} utm`);
    expect(sql).toContain(notEmpty.replaceAll('utm_source', 'utm_campaign'));
    expect(sql).not.toContain('utm_source');
  });

  test('returns the top 50 values by pageviews', async () => {
    await getUTM('website-1', parameters, {});

    const sql = normalize(mock.rawQuery.mock.calls[0][0]);

    expect(sql).toContain(`select ${column} utm, count(*) as views`);
    expect(sql).toContain('group by 1 order by 2 desc limit 50');
  });

  test('limits the scan to the website and date range', async () => {
    await getUTM('website-1', parameters, {});

    const sql = normalize(mock.rawQuery.mock.calls[0][0]);

    expect(sql).toContain(
      mode === 'prisma'
        ? 'where website_event.website_id = {{websiteId::uuid}} and website_event.created_at between {{startDate}} and {{endDate}}'
        : 'where website_id = {websiteId:UUID} and created_at between {startDate:DateTime64} and {endDate:DateTime64}',
    );
  });
});

test('prisma branch joins the session table when a filter needs it', async () => {
  state.mode = 'prisma';
  await getUTM('website-1', parameters, {});

  expect(prismaMock.rawQuery.mock.calls[0][0]).toContain(parseFiltersResult.joinSessionQuery);
});
