import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/clickhouse', () => ({ default: {} }));
vi.mock('@/lib/prisma', () => ({ default: {} }));
vi.mock('@/lib/db', () => ({ CLICKHOUSE: 'clickhouse', PRISMA: 'prisma', runQuery: vi.fn() }));
vi.mock('@/queries/prisma', () => ({ getWebsite: vi.fn() }));

import { extractHeatmapEvents, safePathname } from './extractHeatmapEvents';
import { buildHeatmapPageUrl, type HeatmapPoint, pickSnapshotViewport } from './getHeatmap';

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
  it('resolves same-origin relative and hash paths against the website domain', () => {
    expect(buildHeatmapPageUrl('example.com', '/pricing')).toBe('https://example.com/pricing');
    expect(buildHeatmapPageUrl('example.com', '/#/orders/42')).toBe(
      'https://example.com/#/orders/42',
    );
    expect(buildHeatmapPageUrl('localhost:3000', '/dashboard')).toBe(
      'http://localhost:3000/dashboard',
    );
  });

  it('rejects protocol-relative, backslash, and cross-origin URLs', () => {
    expect(buildHeatmapPageUrl('example.com', '//evil.com/phish')).toBeNull();
    expect(buildHeatmapPageUrl('example.com', ' //evil.com/phish')).toBeNull();
    expect(buildHeatmapPageUrl('example.com', '/\\evil.com/phish')).toBeNull();
    expect(buildHeatmapPageUrl('example.com', 'https://evil.com/phish')).toBeNull();
    expect(buildHeatmapPageUrl('example.com', 'http://example.com/phish')).toBeNull();
    expect(buildHeatmapPageUrl('example.com', 'javascript:alert(1)')).toBeNull();
  });
});

describe('safePathname and extractHeatmapEvents', () => {
  it('collapses leading slashes for http(s) URLs and rejects unsafe schemes or origin-switching paths', () => {
    expect(safePathname('https://example.com//blog?x=1')).toBe('/blog');
    expect(safePathname('/pricing?a=1#top')).toBe('/pricing');
    expect(safePathname('//evil.com/phish')).toBeNull();
    expect(safePathname('/\\evil.com/phish')).toBeNull();
    expect(safePathname('javascript:alert(1)')).toBeNull();
  });

  it('drops clicks when meta href is a protocol-relative external path', () => {
    const events = extractHeatmapEvents([
      {
        type: 4,
        timestamp: 1_700_000_000_000,
        data: { href: '//evil.com/phish', width: 1280, height: 720 },
      },
      { type: 3, timestamp: 1_700_000_000_100, data: { source: 2, type: 2, x: 10, y: 20 } },
    ]);

    expect(events).toEqual([]);
  });
});
