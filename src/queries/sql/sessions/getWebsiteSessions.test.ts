import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getWebsiteSessions } from './getWebsiteSessions';

const { state, prismaMock, clickhouseMock } = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaMock: { pagedRawQuery: vi.fn(), parseFilters: vi.fn() },
  clickhouseMock: {
    pagedRawQuery: vi.fn(),
    parseFilters: vi.fn(),
    getDateStringSQL: (field: string) => field,
  },
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({ default: prismaMock }));
vi.mock('@/lib/clickhouse', () => ({ default: clickhouseMock }));

beforeEach(() => {
  for (const mock of [prismaMock, clickhouseMock]) {
    mock.pagedRawQuery.mockReset().mockResolvedValue({ data: [], count: 0 });
    mock.parseFilters.mockReset().mockReturnValue({ queryParams: {}, useRawEvents: true });
  }
});

describe.each([
  ['prisma', prismaMock],
  ['clickhouse', clickhouseMock],
] as const)('getWebsiteSessions %s branch', (mode, mock) => {
  test('returns one row for a session seen on several hostnames', async () => {
    state.mode = mode;

    await getWebsiteSessions('website-1', {});

    const sql = mock.pagedRawQuery.mock.calls[0][0];
    const [, groupBy] = sql.split(/group by/);

    expect(groupBy).toContain('session_id');
    expect(groupBy).not.toContain('hostname');
    expect(sql).toMatch(/max\([^)]*hostname[^)]*\) as hostname/i);
  });
});
