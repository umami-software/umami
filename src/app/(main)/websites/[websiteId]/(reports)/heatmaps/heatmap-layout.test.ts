import { describe, expect, it } from 'vitest';
import type { HeatmapPoint, HeatmapSnapshot } from '@/queries/sql';
import {
  getBucketPreviewHeight,
  getNormalizedBucketPoints,
  getScreenWidthBuckets,
  getScreenWidthBucketWidth,
  normalizePointToBucket,
} from './heatmap-layout';

function makePoint(overrides: Partial<HeatmapPoint> = {}): HeatmapPoint {
  return {
    x: 1205,
    y: 1115,
    pageX: 1205,
    pageY: 2805,
    pageW: 2411,
    pageH: 2984,
    viewportW: 2411,
    viewportH: 1296,
    count: 1,
    ...overrides,
  };
}

describe('heatmap-layout', () => {
  it('assigns ultrawide viewports to the 2560px screen width bucket', () => {
    expect(getScreenWidthBucketWidth(2240)).toBe(1920);
    expect(getScreenWidthBucketWidth(2241)).toBe(2560);
    expect(getScreenWidthBucketWidth(2411)).toBe(2560);
    expect(getScreenWidthBucketWidth(2560)).toBe(2560);
    expect(getScreenWidthBucketWidth(1920)).toBe(1920);
    expect(getScreenWidthBucketWidth(390)).toBe(375);
  });

  it('preserves vertical pageY, y, pageH, and viewportH without scaling by horizontal width ratio', () => {
    const point = makePoint({
      viewportW: 2411,
      viewportH: 1296,
      pageW: 2411,
      pageH: 2984,
      x: 1205,
      y: 1115,
      pageX: 1205,
      pageY: 2805,
    });
    const [bucket] = getScreenWidthBuckets([point]);

    expect(bucket.width).toBe(2560);
    expect(bucket.pageH).toBe(2984);
    expect(bucket.viewportH).toBe(1296);

    const normalized = normalizePointToBucket(point, bucket);
    expect(normalized.y).toBe(1115);
    expect(normalized.pageY).toBe(2805);
    expect(normalized.pageH).toBe(2984);
    expect(normalized.viewportH).toBe(1296);
    expect(Math.round(normalized.pageX)).toBe(1279);
  });

  it('keeps narrower desktop clicks inside the page height instead of pushing them past the footer', () => {
    const point = makePoint({
      viewportW: 1700,
      viewportH: 1000,
      pageW: 1700,
      pageH: 2984,
      pageX: 850,
      pageY: 2805,
    });
    const [bucket] = getScreenWidthBuckets([point]);

    expect(bucket.width).toBe(1920);
    expect(bucket.pageH).toBe(2984);

    const normalized = normalizePointToBucket(point, bucket);
    expect(normalized.pageX).toBe(960);
    expect(normalized.pageY).toBe(2805);
    expect(normalized.pageH).toBe(2984);
  });

  it('scales horizontal coordinates proportionally without pushing left-edge clicks negative', () => {
    const leftEdgeClick = makePoint({
      viewportW: 2150,
      viewportH: 1200,
      pageW: 2150,
      pageH: 2400,
      x: 80,
      y: 40,
      pageX: 80,
      pageY: 40,
    });
    const [bucket] = getScreenWidthBuckets([leftEdgeClick]);
    expect(bucket.width).toBe(1920);

    const normalized = normalizePointToBucket(leftEdgeClick, bucket);
    expect(normalized.pageX).toBeGreaterThan(0);
    expect(Math.round(normalized.pageX)).toBe(71);
    expect(normalized.pageY).toBe(40);
  });

  it('uses proportional horizontal scaling while preserving vertical pageY on mobile viewports', () => {
    const mobilePoint = makePoint({
      viewportW: 390,
      viewportH: 844,
      pageW: 390,
      pageH: 4200,
      x: 195,
      y: 400,
      pageX: 195,
      pageY: 3900,
    });
    const [bucket] = getScreenWidthBuckets([mobilePoint]);
    expect(bucket.width).toBe(375);
    expect(bucket.pageH).toBe(4200);

    const normalized = normalizePointToBucket(mobilePoint, bucket);
    expect(Math.round(normalized.pageX)).toBe(188);
    expect(normalized.pageY).toBe(3900);
    expect(normalized.pageH).toBe(4200);
  });

  it('groups normalized clicks within the active bucket and ignores other buckets', () => {
    const a = makePoint({ viewportW: 1920, pageW: 1920, pageX: 960, pageY: 2800, count: 2 });
    const b = makePoint({ viewportW: 1700, pageW: 1700, pageX: 850, pageY: 2800, count: 3 });
    const mobile = makePoint({ viewportW: 390, pageW: 390, pageX: 195, pageY: 2800, count: 4 });
    const buckets = getScreenWidthBuckets([a, b, mobile]);
    const desktopBucket = buckets.find(bucket => bucket.width === 1920);

    expect(desktopBucket).toBeDefined();
    if (!desktopBucket) {
      return;
    }

    const grouped = getNormalizedBucketPoints([a, b, mobile], desktopBucket);
    expect(grouped).toHaveLength(1);
    expect(grouped[0].pageX).toBe(960);
    expect(grouped[0].pageY).toBe(2800);
    expect(grouped[0].count).toBe(5);
  });

  it('uses the selected bucket page height when switching away from the server snapshot width', () => {
    const desktopPoint = makePoint({
      viewportW: 1920,
      viewportH: 1080,
      pageW: 1920,
      pageH: 2984,
      count: 10,
    });
    const mobilePoint = makePoint({
      viewportW: 390,
      viewportH: 844,
      pageW: 390,
      pageH: 5200,
      count: 2,
    });
    const buckets = getScreenWidthBuckets([desktopPoint, mobilePoint]);
    const mobileBucket = buckets.find(b => b.width === 375) ?? null;
    const desktopBucket = buckets.find(b => b.width === 1920) ?? null;
    const snapshot: HeatmapSnapshot = {
      kind: 'iframe',
      id: 'snap-1',
      url: 'https://example.com/',
      viewportW: 1920,
      viewportH: 1080,
      pageW: 1920,
      pageH: 2950,
    };

    expect(mobileBucket).not.toBeNull();
    expect(desktopBucket).not.toBeNull();
    // Matching width bucket keeps the outlier-filtered server snapshot height.
    expect(getBucketPreviewHeight(desktopBucket, snapshot)).toBe(2950);
    // Switching to mobile uses the mobile bucket's real page height instead of clipping at 2950px.
    expect(getBucketPreviewHeight(mobileBucket, snapshot)).toBe(5200);
    // Without a snapshot, falls back to the selected bucket's page height.
    expect(getBucketPreviewHeight(mobileBucket, null)).toBe(5200);
  });

  it('ignores outlier pageH values when sizing other screen width buckets', () => {
    const laptopPoints = [
      makePoint({
        viewportW: 1440,
        viewportH: 900,
        pageW: 1440,
        pageH: 900,
        pageY: 865,
        count: 3,
      }),
      makePoint({
        viewportW: 1440,
        viewportH: 900,
        pageW: 1440,
        pageH: 900,
        pageY: 450,
        count: 1,
      }),
      makePoint({
        viewportW: 1440,
        viewportH: 900,
        pageW: 1440,
        pageH: 2239,
        pageY: 449,
        count: 1,
      }),
    ];
    const [laptopBucket] = getScreenWidthBuckets(laptopPoints);
    const desktopSnapshot: HeatmapSnapshot = {
      kind: 'iframe',
      id: 'snap-desktop',
      url: 'https://example.com/',
      viewportW: 1920,
      viewportH: 1080,
      pageW: 1920,
      pageH: 1080,
    };

    expect(laptopBucket.pageH).toBe(900);
    expect(getBucketPreviewHeight(laptopBucket, desktopSnapshot)).toBe(900);
  });

  it('extends a bucket past its common pageH only far enough to include its clicks', () => {
    const laptopPoints = [
      makePoint({
        viewportW: 1440,
        viewportH: 900,
        pageW: 1440,
        pageH: 900,
        pageY: 865,
        count: 3,
      }),
      makePoint({
        viewportW: 1440,
        viewportH: 900,
        pageW: 1440,
        pageH: 2239,
        pageY: 1500,
        count: 1,
      }),
    ];
    const [laptopBucket] = getScreenWidthBuckets(laptopPoints);
    const desktopSnapshot: HeatmapSnapshot = {
      kind: 'iframe',
      id: 'snap-desktop',
      url: 'https://example.com/',
      viewportW: 1920,
      viewportH: 1080,
      pageW: 1920,
      pageH: 1080,
    };

    expect(laptopBucket.pageH).toBe(1500);
    expect(getBucketPreviewHeight(laptopBucket, desktopSnapshot)).toBe(1500);
  });

  it('keeps short single-screen buckets at their recorded viewportH for 100vh previews', () => {
    const landscapeMobile = makePoint({
      viewportW: 768,
      viewportH: 400,
      pageW: 768,
      pageH: 400,
      pageY: 320,
      count: 2,
    });
    const [tabletBucket] = getScreenWidthBuckets([landscapeMobile]);
    const desktopSnapshot: HeatmapSnapshot = {
      kind: 'iframe',
      id: 'snap-desktop',
      url: 'https://example.com/',
      viewportW: 1920,
      viewportH: 1080,
      pageW: 1920,
      pageH: 1080,
    };

    expect(tabletBucket.pageH).toBe(400);
    expect(getBucketPreviewHeight(tabletBucket, desktopSnapshot)).toBe(400);
  });
});
