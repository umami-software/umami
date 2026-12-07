import type { HeatmapPoint, HeatmapSnapshot } from '@/queries/sql';

export const SCREEN_WIDTH_BUCKETS = [320, 375, 425, 768, 1024, 1440, 1920, 2560] as const;

export interface ScreenWidthBucket {
  width: number;
  // Most common real viewport width in the bucket. The preview renders at this width so text
  // wraps the way most of the bucket's visitors saw it.
  previewWidth: number;
  viewportH: number;
  pageW: number;
  pageH: number;
  positions: number;
  count: number;
  minViewportW: number;
  maxViewportW: number;
}

export interface ScreenWidthMetric {
  pageW: number;
  pageH: number;
  viewportW: number;
  viewportH: number;
  pageY?: number;
  count: number;
}

export interface ScreenWidthBucketOptions {
  pageSize?: 'common' | 'weightedAverage';
}

export function getScreenWidthBucketWidth(viewportW: number) {
  // Use the widest bucket that fits the visitor's screen, so the preview renders on the same
  // side of min-width CSS breakpoints that match a bucket width (e.g. 768, 1024).
  return SCREEN_WIDTH_BUCKETS.reduce(
    (best, width) => (width <= viewportW ? width : best),
    SCREEN_WIDTH_BUCKETS[0],
  );
}

function pickCommonPageHeight(pageHCounts: Map<number, number>, maxPageY: number) {
  let commonPageH = 0;
  let commonPageHCount = 0;

  for (const [pageH, count] of pageHCounts) {
    if (count > commonPageHCount || (count === commonPageHCount && pageH > commonPageH)) {
      commonPageH = pageH;
      commonPageHCount = count;
    }
  }

  return Math.max(commonPageH, Math.ceil(maxPageY));
}

function pickCommonViewportWidth(viewportWCounts: Map<number, number>) {
  let commonViewportW = 0;
  let commonViewportWCount = 0;

  for (const [viewportW, count] of viewportWCounts) {
    if (
      count > commonViewportWCount ||
      (count === commonViewportWCount && viewportW < commonViewportW)
    ) {
      commonViewportW = viewportW;
      commonViewportWCount = count;
    }
  }

  return commonViewportW;
}

export function getScreenWidthBuckets(
  metrics: ScreenWidthMetric[],
  options: ScreenWidthBucketOptions = {},
): ScreenWidthBucket[] {
  if (!metrics.length) {
    return [];
  }

  const buckets = new Map<
    number,
    ScreenWidthBucket & {
      weightedPageW: number;
      weightedPageH: number;
      weightedViewportH: number;
      maxPageY: number;
      pageHCounts: Map<number, number>;
      viewportWCounts: Map<number, number>;
    }
  >();
  const pageSize = options.pageSize ?? 'common';

  for (const metric of metrics) {
    const width = getScreenWidthBucketWidth(metric.viewportW);
    const scale = width / Math.max(1, metric.viewportW);
    // Responsive pages do not scale vertically in proportion to viewport width;
    // keep recorded vertical CSS pixels intact so coordinates match the iframe preview.
    const viewportH = metric.viewportH;
    const pageW = Math.max(width, metric.pageW * scale);
    const pageH = Math.max(viewportH, metric.pageH);
    const roundedPageH = Math.round(pageH);
    const pageY =
      typeof metric.pageY === 'number' && Number.isFinite(metric.pageY)
        ? Math.max(0, metric.pageY)
        : 0;
    const existing = buckets.get(width);

    if (existing) {
      existing.positions += 1;
      existing.count += metric.count;
      existing.pageW = Math.max(existing.pageW, pageW);
      existing.pageH = Math.max(existing.pageH, pageH);
      existing.weightedPageW += pageW * metric.count;
      existing.weightedPageH += pageH * metric.count;
      existing.weightedViewportH += viewportH * metric.count;
      existing.maxPageY = Math.max(existing.maxPageY, pageY);
      existing.pageHCounts.set(
        roundedPageH,
        (existing.pageHCounts.get(roundedPageH) ?? 0) + metric.count,
      );
      existing.viewportWCounts.set(
        metric.viewportW,
        (existing.viewportWCounts.get(metric.viewportW) ?? 0) + metric.count,
      );
      existing.minViewportW = Math.min(existing.minViewportW, metric.viewportW);
      existing.maxViewportW = Math.max(existing.maxViewportW, metric.viewportW);
      continue;
    }

    buckets.set(width, {
      width,
      previewWidth: metric.viewportW,
      viewportH,
      pageW,
      pageH,
      positions: 1,
      count: metric.count,
      minViewportW: metric.viewportW,
      maxViewportW: metric.viewportW,
      weightedPageW: pageW * metric.count,
      weightedPageH: pageH * metric.count,
      weightedViewportH: viewportH * metric.count,
      maxPageY: pageY,
      pageHCounts: new Map([[roundedPageH, metric.count]]),
      viewportWCounts: new Map([[metric.viewportW, metric.count]]),
    });
  }

  return SCREEN_WIDTH_BUCKETS.map(width => buckets.get(width))
    .filter(
      (
        bucket,
      ): bucket is ScreenWidthBucket & {
        weightedPageW: number;
        weightedPageH: number;
        weightedViewportH: number;
        maxPageY: number;
        pageHCounts: Map<number, number>;
        viewportWCounts: Map<number, number>;
      } => Boolean(bucket),
    )
    .map(
      ({
        weightedPageW,
        weightedPageH,
        weightedViewportH,
        maxPageY,
        pageHCounts,
        viewportWCounts,
        ...bucket
      }) => {
        const previewWidth = pickCommonViewportWidth(viewportWCounts);
        // pageW was accumulated at the bucket width; rescale it to the preview width.
        const pageW =
          pageSize === 'weightedAverage' ? weightedPageW / Math.max(1, bucket.count) : bucket.pageW;

        return {
          ...bucket,
          previewWidth,
          viewportH: Math.max(1, Math.round(weightedViewportH / Math.max(1, bucket.count))),
          pageW: Math.max(previewWidth, Math.round((pageW * previewWidth) / bucket.width)),
          pageH: Math.max(
            1,
            Math.round(
              pageSize === 'weightedAverage'
                ? weightedPageH / Math.max(1, bucket.count)
                : pickCommonPageHeight(pageHCounts, maxPageY),
            ),
          ),
        };
      },
    );
}

export function getDefaultScreenWidthBucket(buckets: ScreenWidthBucket[]) {
  return buckets.reduce<ScreenWidthBucket | null>(
    (best, bucket) => (!best || bucket.count > best.count ? bucket : best),
    null,
  );
}

export function normalizePointToBucket(
  point: HeatmapPoint,
  bucket: ScreenWidthBucket,
): HeatmapPoint {
  const scale = bucket.previewWidth / Math.max(1, point.viewportW);
  const viewportH = Math.max(1, Math.round(point.viewportH));

  return {
    ...point,
    x: point.x * scale,
    y: point.y,
    pageX: point.pageX * scale,
    pageY: point.pageY,
    pageW: Math.max(bucket.previewWidth, point.pageW * scale),
    pageH: Math.max(viewportH, point.pageH),
    viewportW: bucket.previewWidth,
    viewportH,
  };
}

export function getNormalizedBucketPoints(points: HeatmapPoint[], bucket: ScreenWidthBucket) {
  const groupedPoints = new Map<string, HeatmapPoint>();

  for (const point of points) {
    if (getScreenWidthBucketWidth(point.viewportW) !== bucket.width) {
      continue;
    }

    const normalized = normalizePointToBucket(point, bucket);
    const pageX = Math.round(normalized.pageX);
    const pageY = Math.round(normalized.pageY);
    const key = `${pageX}:${pageY}`;
    const existing = groupedPoints.get(key);

    if (existing) {
      existing.count += normalized.count;
      existing.pageW = Math.max(existing.pageW, normalized.pageW);
      existing.pageH = Math.max(existing.pageH, normalized.pageH);
      continue;
    }

    groupedPoints.set(key, {
      ...normalized,
      x: Math.round(normalized.x),
      y: Math.round(normalized.y),
      pageX,
      pageY,
    });
  }

  return Array.from(groupedPoints.values());
}

export function getSnapshotFrameHeight(dimensions: { pageH: number; viewportH: number }) {
  const { pageH, viewportH } = dimensions;

  // Use the recorded viewport height for near-single-screen pages so `100vh` matches the visitor's screen.
  if (pageH <= viewportH * 1.25) {
    return viewportH;
  }

  return pageH;
}

export function getBucketPreviewHeight(
  viewport: ScreenWidthBucket | null,
  snapshot: HeatmapSnapshot | null,
) {
  if (snapshot) {
    if (!viewport || getScreenWidthBucketWidth(snapshot.viewportW) === viewport.width) {
      return getSnapshotFrameHeight(snapshot);
    }

    return getSnapshotFrameHeight({ pageH: viewport.pageH, viewportH: viewport.viewportH });
  }

  return viewport?.pageH ?? 0;
}
