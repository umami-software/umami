'use client';
import {
  Column,
  Icon,
  Row,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Text,
} from '@umami/react-zen';
import { Laptop, Monitor, Smartphone, Tablet } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { EmptyPlaceholder } from '@/components/common/EmptyPlaceholder';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useHeatmapQuery } from '@/components/hooks';
import { Flame } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { formatLongNumber } from '@/lib/format';
import type { HeatmapMode, HeatmapPoint, HeatmapResult, HeatmapSnapshot } from '@/queries/sql';
import { ReportModal, useReportModal } from '../ReportModal';
import styles from './Heatmap.module.css';
import {
  getBucketPreviewHeight,
  getDefaultScreenWidthBucket,
  getNormalizedBucketPoints,
  getScreenWidthBuckets,
  getScreenWidthBucketWidth,
  getSnapshotFrameHeight,
  SCREEN_WIDTH_BUCKETS,
  type ScreenWidthBucket,
} from './heatmap-layout';

const SCROLL_BUCKET_SIZE = 10;

export function HeatmapModeToggle({
  value,
  onChange,
}: {
  value: HeatmapMode;
  onChange: (value: HeatmapMode) => void;
}) {
  return (
    <SegmentedControl
      value={value}
      onChange={onChange}
      items={[
        { value: 'click', label: 'Clicks' },
        { value: 'scroll', label: 'Scroll' },
      ]}
    />
  );
}

/** The page named by the `heatmap` URL parameter, opened over the heatmaps table. */
export function HeatmapModal({
  websiteId,
  mode,
  onModeChange,
}: {
  websiteId: string;
  mode: HeatmapMode;
  onModeChange: (mode: HeatmapMode) => void;
}) {
  const { id: urlPath, close } = useReportModal('heatmap');
  const {
    data: detailData,
    error,
    isLoading,
    isFetching,
  } = useHeatmapQuery(
    {
      websiteId,
      urlPath: urlPath || undefined,
      mode,
    },
    {
      enabled: Boolean(urlPath),
    },
  );

  const detailLoading = Boolean(urlPath) && (isLoading || isFetching);
  const points = detailData?.points ?? [];
  const scroll = detailData?.scroll;
  const snapshot = detailData?.snapshot ?? null;

  const clickBuckets = useMemo(() => getScreenWidthBuckets(points), [points]);
  const scrollMetrics = useMemo(() => getScrollScreenWidthMetrics(scroll), [scroll]);
  const scrollBuckets = useMemo(
    () => getScreenWidthBuckets(scrollMetrics, { pageSize: 'weightedAverage' }),
    [scrollMetrics],
  );

  const screenWidthBuckets = mode === 'scroll' ? scrollBuckets : clickBuckets;
  const { viewport, setSelectedScreenWidth } = useSelectedScreenWidthBucket(screenWidthBuckets);

  const visiblePoints = useMemo(() => {
    if (mode !== 'click' || !viewport) {
      return [];
    }

    return getNormalizedBucketPoints(points, viewport);
  }, [mode, points, viewport]);

  const selectedScrollBuckets = useMemo(
    () => (mode === 'scroll' ? getSelectedScrollBuckets(scroll, viewport) : []),
    [mode, scroll, viewport],
  );

  const totalClicks = useMemo(
    () => visiblePoints.reduce((sum, point) => sum + point.count, 0),
    [visiblePoints],
  );

  const totalSessions = viewport?.count ?? 0;
  const pageW = viewport?.pageW ?? scroll?.pageW ?? 0;
  const pageH = viewport?.pageH ?? scroll?.pageH ?? 0;
  const viewportW = viewport?.previewWidth ?? scroll?.viewportW ?? 0;
  const viewportH = viewport?.viewportH ?? scroll?.viewportH ?? 0;
  const hasScrollData = Boolean(
    viewport &&
      selectedScrollBuckets.length > 0 &&
      totalSessions > 0 &&
      pageW &&
      pageH &&
      viewportW,
  );

  const bucketDescription = viewport
    ? viewport.minViewportW === viewport.maxViewportW
      ? `Recorded at ${viewport.minViewportW}px wide`
      : `Grouped recorded widths from ${viewport.minViewportW}px to ${viewport.maxViewportW}px`
    : undefined;

  const summaryText = detailLoading
    ? 'Loading heatmap...'
    : error
      ? 'Unable to load heatmap.'
      : mode === 'scroll'
        ? hasScrollData
          ? `${formatLongNumber(totalSessions)} sessions · page ${pageW}×${pageH}${viewportH ? ` · viewport ${viewportW}×${viewportH}` : ''}`
          : 'No scroll data for this page yet.'
        : viewport
          ? `${visiblePoints.length} positions · ${formatLongNumber(totalClicks)} clicks`
          : 'No click data for this page yet.';

  return (
    <ReportModal
      open={Boolean(urlPath)}
      label={urlPath}
      icon={<Flame />}
      title={urlPath}
      subtitle={
        <Text color="muted" className={styles.summaryStat} title={bucketDescription}>
          {summaryText}
        </Text>
      }
      onClose={close}
    >
      {urlPath && (
        <Column gap="5">
          <Row
            alignItems="center"
            justifyContent="space-between"
            gap="3"
            className={styles.modalToolbar}
          >
            <HeatmapModeToggle value={mode} onChange={onModeChange} />
            {!detailLoading && (
              <ScreenWidthSelect
                buckets={screenWidthBuckets}
                value={viewport?.width ?? null}
                onChange={setSelectedScreenWidth}
              />
            )}
          </Row>

          {error && !detailLoading ? (
            <ErrorMessage />
          ) : mode === 'scroll' ? (
            <ScrollHeatmapCanvas
              scroll={scroll}
              selectedBuckets={selectedScrollBuckets}
              viewport={viewport}
              snapshot={snapshot}
              isLoading={detailLoading}
            />
          ) : (
            <ClickHeatmapCanvas
              visible={visiblePoints}
              viewport={viewport}
              snapshot={snapshot}
              isLoading={detailLoading}
            />
          )}
        </Column>
      )}
    </ReportModal>
  );
}

function useSelectedScreenWidthBucket(screenWidthBuckets: ScreenWidthBucket[]) {
  const [selectedScreenWidth, setSelectedScreenWidth] = useState<number | null>(null);
  const defaultScreenWidth = useMemo(
    () => getDefaultScreenWidthBucket(screenWidthBuckets)?.width ?? null,
    [screenWidthBuckets],
  );

  useEffect(() => {
    const availableWidths = new Set(screenWidthBuckets.map(bucket => bucket.width));

    setSelectedScreenWidth(current => {
      if (!defaultScreenWidth) {
        return null;
      }

      return current && availableWidths.has(current) ? current : defaultScreenWidth;
    });
  }, [defaultScreenWidth, screenWidthBuckets]);

  const viewport = useMemo(() => {
    const activeWidth = selectedScreenWidth ?? defaultScreenWidth;

    return screenWidthBuckets.find(bucket => bucket.width === activeWidth) ?? null;
  }, [defaultScreenWidth, screenWidthBuckets, selectedScreenWidth]);

  return { viewport, setSelectedScreenWidth };
}

function getScrollScreenWidthMetrics(scroll: HeatmapResult['scroll'] | undefined) {
  return (
    scroll?.buckets.map(bucket => ({
      pageW: bucket.pageW,
      pageH: bucket.pageH,
      viewportW: bucket.viewportW,
      viewportH: bucket.viewportH,
      count: bucket.sessions,
    })) ?? []
  );
}

function getSelectedScrollBuckets(
  scroll: HeatmapResult['scroll'] | undefined,
  bucket: ScreenWidthBucket | null,
) {
  if (!scroll || !bucket) {
    return [];
  }

  const sessionsByDepth = new Map<number, number>();

  for (const row of scroll.buckets) {
    if (getScreenWidthBucketWidth(row.viewportW) !== bucket.width) {
      continue;
    }

    sessionsByDepth.set(row.depth, (sessionsByDepth.get(row.depth) ?? 0) + row.sessions);
  }

  return Array.from(sessionsByDepth.entries())
    .map(([depth, sessions]) => ({ depth, sessions }))
    .sort((a, b) => a.depth - b.depth);
}

function useCanvasFit(renderWidth: number, renderHeight: number) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [availableWidth, setAvailableWidth] = useState(0);

  useEffect(() => {
    const updateAvailableSize = () => {
      const width = wrapperRef.current?.clientWidth ?? 0;

      setAvailableWidth(current => (current === width ? current : width));
    };

    updateAvailableSize();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateAvailableSize) : null;

    if (wrapperRef.current && resizeObserver) {
      resizeObserver.observe(wrapperRef.current);
    }

    window.addEventListener('resize', updateAvailableSize);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener('resize', updateAvailableSize);
    };
  }, []);

  const safeWidth = Math.max(1, renderWidth);
  const safeHeight = Math.max(1, renderHeight);
  const scale = availableWidth ? Math.min(1, availableWidth / safeWidth) : 1;

  return {
    wrapperRef,
    scale,
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
  };
}

function ScreenWidthSelect({
  buckets,
  value,
  onChange,
}: {
  buckets: ScreenWidthBucket[];
  value: number | null;
  onChange: (value: number) => void;
}) {
  const bucketsByWidth = useMemo(
    () => new Map(buckets.map(bucket => [bucket.width, bucket])),
    [buckets],
  );

  if (!value || buckets.length === 0) {
    return null;
  }

  return (
    <Row alignItems="center" gap="2" className={styles.screenWidthControl}>
      <Text color="muted" className={styles.screenWidthLabel}>
        Screen width:
      </Text>
      <Select value={value} onValueChange={nextValue => onChange(Number(nextValue))}>
        <SelectTrigger aria-label="Screen width" style={{ minHeight: 36, minWidth: 132 }}>
          <SelectValue>{() => <ScreenWidthValue width={value} />}</SelectValue>
        </SelectTrigger>
        <SelectContent alignItemWithTrigger={false} style={{ width: 176, maxHeight: 420 }}>
          <SelectGroup>
            {SCREEN_WIDTH_BUCKETS.map(width => {
              const bucket = bucketsByWidth.get(width);

              return (
                <SelectItem key={width} value={width} disabled={!bucket}>
                  <Row alignItems="center" justifyContent="space-between" gap="2">
                    <ScreenWidthValue width={width} />
                    {bucket && (
                      <Text color="muted" className={styles.screenWidthCount}>
                        {formatLongNumber(bucket.count)}
                      </Text>
                    )}
                  </Row>
                </SelectItem>
              );
            })}
          </SelectGroup>
        </SelectContent>
      </Select>
    </Row>
  );
}

function ScreenWidthValue({ width }: { width: number }) {
  return (
    <Row alignItems="center" gap="2" className={styles.screenWidthValue}>
      <ScreenWidthIcon width={width} />
      <Text>{width} px</Text>
    </Row>
  );
}

function ScreenWidthIcon({ width }: { width: number }) {
  const DeviceIcon =
    width < 768 ? Smartphone : width < 1200 ? Tablet : width < 1600 ? Laptop : Monitor;

  return (
    <Icon size="sm">
      <DeviceIcon />
    </Icon>
  );
}

function ClickHeatmapCanvas({
  visible,
  viewport,
  snapshot,
  isLoading,
}: {
  visible: HeatmapPoint[];
  viewport: ScreenWidthBucket | null;
  snapshot: HeatmapSnapshot | null;
  isLoading: boolean;
}) {
  const [snapshotReady, setSnapshotReady] = useState(false);

  const maxCount = useMemo(
    () => visible.reduce((max, point) => Math.max(point.count, max), 1),
    [visible],
  );

  const handleSnapshotReady = useCallback(() => setSnapshotReady(true), []);
  const hasSnapshot = Boolean(snapshot);

  useEffect(() => {
    setSnapshotReady(!hasSnapshot);
  }, [hasSnapshot, snapshot?.id]);

  const overlayGutter = Math.max(48, Math.round((viewport?.previewWidth ?? 1920) * 0.04));
  const maxPointX = visible.reduce((max, point) => Math.max(max, point.pageX), 0);
  // Keep the canvas sized to real content and clip outlier clicks instead of stretching it.
  const baseWidth = Math.max(viewport?.pageW ?? 0, maxPointX + overlayGutter, 1);
  const renderWidth = viewport?.previewWidth ?? snapshot?.viewportW ?? baseWidth;
  // Match the canvas height to the snapshot height we actually render for the active bucket.
  const contentHeight = getBucketPreviewHeight(viewport, snapshot);
  const renderHeight = Math.max(contentHeight, 640);
  const hasMeasuredWidth = Boolean(viewport?.width || snapshot?.viewportW || maxPointX);
  const fit = useCanvasFit(renderWidth, renderHeight);
  const canvasWidth = hasMeasuredWidth ? `${fit.width}px` : '100%';
  const canvasHeight = hasMeasuredWidth ? `${fit.height}px` : undefined;
  const overlayPageW = renderWidth;
  const shouldRenderSnapshot = renderWidth > 0 && hasSnapshot;
  const showOverlay = !shouldRenderSnapshot || snapshotReady;

  return (
    <div ref={fit.wrapperRef} className={styles.canvasWrapper}>
      <div
        className={styles.canvas}
        style={{
          width: canvasWidth,
          height: canvasHeight,
          aspectRatio: `${Math.max(1, renderWidth)} / ${Math.max(1, renderHeight)}`,
        }}
      >
        {isLoading ? (
          <CanvasLoading />
        ) : !viewport || visible.length === 0 ? (
          <EmptyPlaceholder
            icon={<Flame />}
            description="No click data for this page yet."
            minHeight="360px"
          />
        ) : (
          <div
            className={styles.canvasSurface}
            style={{
              width: Math.max(1, renderWidth),
              height: Math.max(1, renderHeight),
              transform: `scale(${fit.scale})`,
            }}
          >
            <div className={styles.snapshotClip}>
              {shouldRenderSnapshot && !snapshotReady && <CanvasLoading />}
              {shouldRenderSnapshot && snapshot && (
                <SnapshotPreview
                  snapshot={snapshot}
                  height={contentHeight || undefined}
                  onReady={handleSnapshotReady}
                />
              )}
            </div>
            {showOverlay && (
              <div className={styles.overlay}>
                {visible.map((point, index) => {
                  const intensity = Math.min(1, point.count / maxCount);
                  const size = 24 + intensity * 36;
                  const centerX = Math.max(0, Math.min(overlayPageW, point.pageX));
                  // Don't clamp to the canvas height: points below the real
                  // content overflow and are clipped by the canvas instead of
                  // piling up on the bottom edge.
                  const centerY = Math.max(0, point.pageY);

                  return (
                    <div
                      key={`${point.pageX}-${point.pageY}-${index}`}
                      className={styles.dot}
                      style={{
                        left: centerX,
                        top: centerY,
                        width: size,
                        height: size,
                        transform: 'translate(-50%, -50%)',
                        opacity: 0.25 + intensity * 0.55,
                      }}
                      title={`${point.count} click${point.count === 1 ? '' : 's'}`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function ScrollHeatmapCanvas({
  scroll,
  selectedBuckets,
  viewport,
  snapshot,
  isLoading,
}: {
  scroll: HeatmapResult['scroll'] | undefined;
  selectedBuckets: { depth: number; sessions: number }[];
  viewport: ScreenWidthBucket | null;
  snapshot: HeatmapSnapshot | null;
  isLoading: boolean;
}) {
  const [snapshotReady, setSnapshotReady] = useState(false);
  const handleSnapshotReady = useCallback(() => setSnapshotReady(true), []);
  const hasSnapshot = Boolean(snapshot);

  useEffect(() => {
    setSnapshotReady(!hasSnapshot);
  }, [hasSnapshot, snapshot?.id]);

  const totalSessions = viewport?.count ?? 0;
  const pageW = viewport?.pageW ?? scroll?.pageW ?? 0;
  const pageH = viewport?.pageH ?? scroll?.pageH ?? 0;
  const viewportW = viewport?.previewWidth ?? scroll?.viewportW ?? 0;
  const contentHeight = getBucketPreviewHeight(viewport, snapshot) || pageH;
  const baseWidth = Math.max(pageW, 1);
  const baseHeight = Math.max(contentHeight, 640);
  const renderWidth = viewport?.previewWidth ?? snapshot?.viewportW ?? viewportW ?? baseWidth;
  const renderHeight = baseHeight;
  const hasMeasuredWidth = Boolean(viewport?.width || snapshot?.viewportW || viewportW || pageW);
  const fit = useCanvasFit(renderWidth, renderHeight);
  const canvasWidth = hasMeasuredWidth ? `${fit.width}px` : '100%';
  const canvasHeight = hasMeasuredWidth ? `${fit.height}px` : undefined;
  const shouldRenderSnapshot = renderWidth > 0 && hasSnapshot;
  const showOverlay = !shouldRenderSnapshot || snapshotReady;
  const hasScrollData = Boolean(
    viewport && selectedBuckets.length > 0 && totalSessions > 0 && pageW && pageH && viewportW,
  );

  type Band = { fromPct: number; toPct: number; reached: number; ratio: number };
  const bands: Band[] = [];
  const sessionsByDepth = new Map(selectedBuckets.map(bucket => [bucket.depth, bucket.sessions]));
  let dropped = 0;

  for (let depth = 0; depth < 100; depth += SCROLL_BUCKET_SIZE) {
    const reached = Math.max(0, totalSessions - dropped);
    dropped += sessionsByDepth.get(depth) ?? 0;
    const nextReached = Math.max(0, totalSessions - dropped);
    const ratio = totalSessions ? nextReached / totalSessions : 0;

    if (reached > 0) {
      bands.push({
        fromPct: depth,
        toPct: Math.min(100, depth + SCROLL_BUCKET_SIZE),
        reached: nextReached,
        ratio,
      });
    }
  }

  return (
    <div ref={fit.wrapperRef} className={styles.canvasWrapper}>
      <div
        className={styles.canvas}
        style={{
          width: canvasWidth,
          height: canvasHeight,
          aspectRatio: `${Math.max(1, renderWidth)} / ${Math.max(1, renderHeight)}`,
        }}
      >
        {isLoading ? (
          <CanvasLoading />
        ) : !hasScrollData ? (
          <EmptyPlaceholder
            icon={<Flame />}
            description="No scroll data for this page yet."
            minHeight="360px"
          />
        ) : (
          <div
            className={styles.canvasSurface}
            style={{
              width: Math.max(1, renderWidth),
              height: Math.max(1, renderHeight),
              transform: `scale(${fit.scale})`,
            }}
          >
            {/* Same snapshotClip wrapper as the click view: it carries the
              Safari compositing isolation (z-index 0 + isolation) so the
              iframe snapshot cannot paint above the overlay while
              scrolling .canvasWrapper. See issue #4624. */}
            <div className={styles.snapshotClip}>
              {shouldRenderSnapshot && !snapshotReady && <CanvasLoading />}
              {shouldRenderSnapshot && snapshot && (
                <SnapshotPreview
                  snapshot={snapshot}
                  height={contentHeight || undefined}
                  onReady={handleSnapshotReady}
                />
              )}
            </div>
            {showOverlay && (
              <div
                className={styles.overlay}
                style={contentHeight > 0 ? { height: contentHeight, bottom: 'auto' } : undefined}
              >
                {bands.map(band => {
                  const intensity = band.ratio;
                  const hue = Math.round(60 - intensity * 60);

                  return (
                    <div
                      key={band.fromPct}
                      className={styles.scrollBand}
                      style={{
                        top: `${band.fromPct}%`,
                        height: `${Math.max(0, band.toPct - band.fromPct)}%`,
                        background:
                          intensity > 0
                            ? `hsla(${hue}, 90%, 55%, ${0.12 + intensity * 0.45})`
                            : 'none',
                      }}
                      title={`${band.toPct}% depth - ${formatLongNumber(band.reached)} sessions reached`}
                    >
                      <span
                        className={styles.scrollBandLabel}
                        // Counter-scale the label by the inverse of the canvas
                        // scale so its on-screen size stays constant while the
                        // bands resize with the rest of the overlay.
                        style={{ transform: `scale(${1 / fit.scale})` }}
                      >
                        {band.toPct}% depth - {Math.round(intensity * 100)}% reached
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function SnapshotPreview({
  snapshot,
  height,
  onReady,
}: {
  snapshot: HeatmapSnapshot;
  height?: number;
  onReady: () => void;
}) {
  return <IframeSnapshot snapshot={snapshot} height={height} onReady={onReady} />;
}

function IframeSnapshot({
  snapshot,
  height,
  onReady,
}: {
  snapshot: HeatmapSnapshot;
  height?: number;
  onReady: () => void;
}) {
  const [available, setAvailable] = useState(true);
  const iframeUrl = snapshot.url;
  const frameHeight = height || getSnapshotFrameHeight(snapshot);

  useEffect(() => {
    setAvailable(true);

    const readyTimer = window.setTimeout(() => onReady(), 1500);

    return () => window.clearTimeout(readyTimer);
  }, [onReady, snapshot.id]);

  const handleLoad = useCallback(() => onReady(), [onReady]);
  const handleError = useCallback(() => {
    setAvailable(false);
    onReady();
  }, [onReady]);

  if (!available) {
    return null;
  }

  return (
    <div
      className={styles.snapshot}
      style={{
        height: Math.max(1, frameHeight),
      }}
    >
      <iframe
        className={`${styles.snapshotIframe} rr-block`}
        src={iframeUrl}
        title={iframeUrl}
        name="umami.disabled"
        tabIndex={-1}
        loading="lazy"
        scrolling="no"
        referrerPolicy="no-referrer"
        onLoad={handleLoad}
        onError={handleError}
      />
    </div>
  );
}

function CanvasLoading() {
  return <Skeleton aria-busy="true" className={styles.canvasLoading} style={{ borderRadius: 0 }} />;
}
