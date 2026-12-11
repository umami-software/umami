import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getRetention } from './getRetention';

const { state, prismaMock, clickhouseMock } = vi.hoisted(() => {
  const getDateSQL = (field: string, unit: string, timezone?: string) =>
    `date(${field}, ${unit}, ${timezone})`;

  return {
    state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
    prismaMock: {
      rawQuery: vi.fn(),
      parseFilters: vi.fn(),
      getDateSQL,
      getDayDiffQuery: (a: string, b: string) => `daydiff(${a}, ${b})`,
      getCastColumnQuery: (field: string, type: string) => `cast(${field} as ${type})`,
    },
    clickhouseMock: { rawQuery: vi.fn(), parseFilters: vi.fn(), getDateSQL },
  };
});

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({ default: prismaMock }));
vi.mock('@/lib/clickhouse', () => ({ default: clickhouseMock }));

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: 'and website_event.url_path = ANY({{path}})',
  joinSessionQuery: 'inner join session on session.session_id = website_event.session_id',
  cohortQuery: 'join (select 1) cohort',
};

const parameters = {
  startDate: new Date('2026-05-01T00:00:00.000Z'),
  endDate: new Date('2026-05-31T23:59:59.999Z'),
  timezone: 'America/New_York',
};

const normalize = (sql: string) => sql.replace(/\s+/g, ' ');

const CTES = ['cohort_items', 'user_activities', 'cohort_size', 'cohort_date'];

// The text of one CTE, from its name up to the next CTE.
function getCte(sql: string, name: string) {
  const text = normalize(sql);
  const next = CTES[CTES.indexOf(name) + 1];

  const find = (cte: string) => text.search(new RegExp(`${cte} as \\(`, 'i'));

  return text.slice(find(name), find(next));
}

beforeEach(() => {
  for (const mock of [prismaMock, clickhouseMock]) {
    mock.rawQuery.mockReset().mockResolvedValue([]);
    mock.parseFilters.mockReset().mockReturnValue(parseFiltersResult);
  }
});

describe.each([
  ['prisma', prismaMock],
  ['clickhouse', clickhouseMock],
] as const)('getRetention %s branch', (mode, mock) => {
  beforeEach(() => {
    state.mode = mode;
  });

  test('passes the website, date range, timezone and filters to parseFilters', async () => {
    await getRetention('website-1', parameters, { path: '/pricing' });

    expect(mock.parseFilters).toHaveBeenCalledWith({
      path: '/pricing',
      websiteId: 'website-1',
      startDate: parameters.startDate,
      endDate: parameters.endDate,
      timezone: 'America/New_York',
    });
    expect(mock.rawQuery.mock.calls[0][1]).toBe(parseFiltersResult.queryParams);
  });

  test('assigns each session to the day of its first event, in the report timezone', async () => {
    await getRetention('website-1', parameters, {});

    const cohort = getCte(mock.rawQuery.mock.calls[0][0], 'cohort_items');
    const day = mode === 'prisma' ? 'website_event.created_at' : 'created_at';

    expect(cohort).toContain(`min(date(${day}, day, America/New_York)) as cohort_date`);
    expect(cohort).toMatch(/group by (website_event\.)?session_id/);
  });

  test('applies filters and cohorts when choosing sessions, not when counting returns', async () => {
    await getRetention('website-1', parameters, {});

    const sql = mock.rawQuery.mock.calls[0][0];
    const cohort = getCte(sql, 'cohort_items');
    const activities = getCte(sql, 'user_activities');

    expect(cohort).toContain(parseFiltersResult.filterQuery);
    expect(cohort).toContain(parseFiltersResult.cohortQuery);
    // A session that matched the filter on its first visit counts as returning on any later
    // visit in range, whatever it viewed then.
    expect(activities).not.toContain(parseFiltersResult.filterQuery);
    expect(activities).toContain('join cohort_items');
  });

  test('limits both scans to the date range', async () => {
    await getRetention('website-1', parameters, {});

    const sql = mock.rawQuery.mock.calls[0][0];
    const range =
      mode === 'prisma'
        ? 'created_at between {{startDate}} and {{endDate}}'
        : 'created_at between {startDate:DateTime64} and {endDate:DateTime64}';

    expect(getCte(sql, 'cohort_items')).toContain(range);
    expect(getCte(sql, 'user_activities')).toContain(range);
  });

  test('reports days 0 to 31 as a percentage of the cohort size', async () => {
    await getRetention('website-1', parameters, {});

    const sql = normalize(mock.rawQuery.mock.calls[0][0]);
    const percentage =
      mode === 'prisma'
        ? 'cast(c.visitors as float) * 100 / s.visitors as percentage'
        : 'c.visitors * 100 / s.visitors as percentage';

    expect(sql).toContain(percentage);
    expect(sql).toContain('where c.day_number <= 31');
    expect(sql).toContain('on c.cohort_date = s.cohort_date');
  });

  test('returns the rows from the query unchanged', async () => {
    const rows = [
      { date: '2026-05-01T00:00:00Z', day: 0, visitors: 4, returnVisitors: 4, percentage: 100 },
      { date: '2026-05-01T00:00:00Z', day: 2, visitors: 4, returnVisitors: 1, percentage: 25 },
    ];
    mock.rawQuery.mockResolvedValue(rows);

    await expect(getRetention('website-1', parameters, {})).resolves.toEqual(rows);
  });
});

test('prisma branch counts days between local dates', async () => {
  state.mode = 'prisma';
  await getRetention('website-1', parameters, {});

  expect(getCte(prismaMock.rawQuery.mock.calls[0][0], 'user_activities')).toContain(
    'daydiff(date(created_at, day, America/New_York), cohort_items.cohort_date) as day_number',
  );
});

test('clickhouse branch counts days between local dates', async () => {
  state.mode = 'clickhouse';
  await getRetention('website-1', parameters, {});

  expect(getCte(clickhouseMock.rawQuery.mock.calls[0][0], 'user_activities')).toContain(
    "toInt32(dateDiff('day', toDate(parseDateTimeBestEffort(cohort_items.cohort_date)), toDate(parseDateTimeBestEffort(date(created_at, day, America/New_York))) )) as day_number",
  );
});
