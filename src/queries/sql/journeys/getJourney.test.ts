import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getJourney } from './getJourney';

const { state, prismaRawQuery, prismaParseFilters, clickhouseRawQuery, clickhouseParseFilters } =
  vi.hoisted(() => ({
    state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
    prismaRawQuery: vi.fn(),
    prismaParseFilters: vi.fn(),
    clickhouseRawQuery: vi.fn(),
    clickhouseParseFilters: vi.fn(),
  }));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: { rawQuery: prismaRawQuery, parseFilters: prismaParseFilters },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: { rawQuery: clickhouseRawQuery, parseFilters: clickhouseParseFilters },
}));

const parameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
  steps: 3,
};

beforeEach(() => {
  state.mode = 'prisma';
  const filters = { filterQuery: '', joinSessionQuery: '', cohortQuery: '', queryParams: {} };
  prismaRawQuery.mockReset().mockResolvedValue([]);
  clickhouseRawQuery.mockReset().mockResolvedValue([]);
  prismaParseFilters.mockReset().mockReturnValue(filters);
  clickhouseParseFilters.mockReset().mockReturnValue(filters);
});

describe.each(['prisma', 'clickhouse'] as const)('%s journey steps', mode => {
  test('merges repeated neighbours before numbering the steps', async () => {
    state.mode = mode;
    await getJourney('website-1', parameters, {} as any);

    const rawQuery = mode === 'prisma' ? prismaRawQuery : clickhouseRawQuery;
    const sql = rawQuery.mock.calls[0][0].replaceAll('website_event.', '').replace(/\s+/g, ' ');

    expect(sql).toContain(mode === 'prisma' ? 'lag(' : 'lagInFrame(toNullable(');
    expect(sql.match(/PARTITION BY visit_id ORDER BY created_at, event_id/g)).toHaveLength(2);
    expect(sql).toContain(
      'AS event_number from ordered_events where previous_event is null or previous_event != "event"',
    );
  });
});

describe('journey result', () => {
  test('still folds repeated neighbours in the returned items', async () => {
    prismaRawQuery.mockResolvedValue([{ e1: '/a', e2: '/a', e3: '/b', count: '2' }]);

    await expect(getJourney('website-1', parameters, {} as any)).resolves.toEqual([
      { items: ['/a', '/b', undefined], count: 2 },
    ]);
  });
});
