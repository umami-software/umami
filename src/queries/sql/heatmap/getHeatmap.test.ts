import { describe, expect, it, vi } from 'vitest';

const { rawQueryMock, parseFiltersMock, db } = vi.hoisted(() => ({
  rawQueryMock: vi.fn(),
  parseFiltersMock: vi.fn(),
  db: { mode: 'prisma' },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: { rawQuery: rawQueryMock, parseFilters: parseFiltersMock },
}));
vi.mock('@/lib/prisma', () => ({
  default: { rawQuery: rawQueryMock, parseFilters: parseFiltersMock },
}));
vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[db.mode]()),
}));
vi.mock('@/queries/prisma', () => ({ getWebsite: vi.fn() }));

import {
  buildHeatmapPageUrl,
  getHeatmap,
  type HeatmapPoint,
  pickSnapshotViewport,
} from './getHeatmap';

function point(pageY: number, pageH: number, count = 1): HeatmapPoint {
  return {
    x: 0,
    y: 0,
    pageX: 100,
    pageY,
    pageW: 1440,
    pageH,
    viewportW: 1440,
    viewportH: 900,
    count,
  };
}

describe('pickSnapshotViewport', () => {
  it('ignores a single taller outlier pageH', () => {
    const result = pickSnapshotViewport([point(865, 900, 3), point(450, 900), point(449, 2239)]);

    expect(result?.pageH).toBe(900);
  });

  it('extends past the most common pageH only to fit the clicks', () => {
    const result = pickSnapshotViewport([point(865, 900, 3), point(1500, 900)]);

    expect(result?.pageH).toBeGreaterThanOrEqual(1500);
    expect(result?.pageH).toBeLessThan(2239);
  });

  it('keeps pageH when all clicks agree', () => {
    expect(pickSnapshotViewport([point(100, 3000, 2)])?.pageH).toBe(3000);
  });
});

describe('buildHeatmapPageUrl', () => {
  it("resolves a page path against the website's domain", () => {
    expect(buildHeatmapPageUrl('example.com', '/pricing')).toBe('https://example.com/pricing');
    expect(buildHeatmapPageUrl('localhost:3000', '/')).toBe('http://localhost:3000/');
  });

  // Page paths come from visitors, so the snapshot iframe must never be pointed at another site.
  it.each([
    '//evil.example/x',
    '/\\evil.example/x',
    '\\\\evil.example/x',
    'https://evil.example/x',
  ])('returns no url for %s, which leaves the website origin', urlPath => {
    expect(buildHeatmapPageUrl('example.com', urlPath)).toBeNull();
  });
});

// The heatmap applies path filters to its own rows, so it has to keep the segment's paths apart
// from the active path filter too (#4869).
describe('getHeatmap path filters', () => {
  it.each([
    [
      'prisma',
      'and h.url_path = ANY({{path}}) and ( h.url_path ilike {{path1}} or h.url_path ilike {{path2}} )',
    ],
    [
      'clickhouse',
      'and h.url_path IN {path:Array(String)} and ( positionCaseInsensitive(h.url_path, {path1:String}) > 0 or positionCaseInsensitive(h.url_path, {path2:String}) > 0 )',
    ],
  ])('joins a match-any segment to the active path filter by and on %s', async (mode, expected) => {
    db.mode = mode;
    rawQueryMock.mockResolvedValue([]);
    parseFiltersMock.mockReturnValue({
      filterQuery: '',
      cohortQuery: '',
      excludeBounceQuery: '',
      joinSessionQuery: '',
      queryParams: {},
    });

    await getHeatmap('website-1', {
      startDate: new Date('2026-09-01T00:00:00.000Z'),
      endDate: new Date('2026-09-02T00:00:00.000Z'),
      path: 'eq./blog/post-1',
      path1: 'c./blog',
      path2: 'c./docs',
      segmentKeys: ['path1', 'path2'],
      segmentMatch: 'any',
    } as any);

    expect(rawQueryMock.mock.lastCall?.[0].replace(/\s+/g, ' ')).toContain(expected);
  });
});
