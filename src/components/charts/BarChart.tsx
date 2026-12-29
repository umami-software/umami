import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@umami/react-zen';
import { colord } from 'colord';
import {
  type MouseEvent,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  DefaultZIndexes,
  Line,
  type MouseHandlerDataParam,
  usePlotArea,
  XAxis,
  YAxis,
  ZIndexLayer,
} from 'recharts';
import {
  Chart,
  type ChartDataset,
  type ChartProps,
  type ChartType,
  getChartTypeStyle,
  getDatasetColor,
  getPointValue,
} from '@/components/charts/Chart';
import {
  type AnnotationMarker,
  type ChartAnnotation,
  ChartAnnotationMarkers,
} from '@/components/charts/ChartAnnotationMarkers';
import { ChartTooltipRow } from '@/components/charts/ChartTooltip';
import { useChartType, useLocale } from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import type { LegendItem } from '@/components/metrics/Legend';
import { getChartBucketIndex, renderDateLabels, renderNumberLabels } from '@/lib/charts';
import { DEFAULT_ANIMATION_DURATION } from '@/lib/constants';
import { DATE_FUNCTIONS, formatDate } from '@/lib/date';
import { formatLongCurrency, formatLongNumber } from '@/lib/format';

const dateFormats = {
  millisecond: 'T',
  second: 'pp',
  minute: 'p',
  hour: 'p - PP',
  day: 'PPPP',
  week: 'PPPP',
  month: 'LLLL yyyy',
  quarter: 'qqq',
  year: 'yyyy',
};

const MAIN_AXIS = 'main';

type LabelRenderer = (label: string, index: number, values: { value: number }[]) => string;

export interface BarChartProps extends ChartProps {
  unit?: string;
  /**
   * Draws every dataset without a `type` of its own as bars or as a line. When omitted, the chart
   * renders a built-in bars/lines toggle backed by `useChartType` unless `showChartToggle` is false.
   */
  chartType?: ChartType;
  /** Whether to render the built-in bars/lines toggle above the chart. Defaults to true when `chartType` is uncontrolled. */
  showChartToggle?: boolean;
  stacked?: boolean;
  /** Draw a bucket's bars side by side instead of overlapping them. */
  grouped?: boolean;
  currency?: string;
  /** Formats a bar's value in the tooltip, for values that are not plain counts. */
  formatValue?: (value: number) => string;
  /** Formats an x-axis label. `values[index].value` is the bucket's timestamp. */
  renderXLabel?: LabelRenderer;
  /** Formats a y-axis label. `label` is the tick value. */
  renderYLabel?: LabelRenderer;
  minDate?: Date;
  maxDate?: Date;
  /** Called with the start of the clicked bar's time bucket. */
  onBarClick?: (date: Date) => void;
}

interface PlotArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface Series {
  key: string;
  index: number;
  dataset: ChartDataset;
  hidden: boolean;
}

interface BandCursorProps {
  /** Number of buckets on the x axis. */
  count: number;
  // Passed in by Recharts when it renders the cursor.
  points?: { x: number; y: number }[];
  top?: number;
  width?: number;
  height?: number;
}

/**
 * Highlights the hovered bucket with a band the width of the bucket. Recharts only draws a band
 * for BarChart; ComposedChart gets a line, drawn above the bars. The band goes in the cursor
 * rectangle layer, which is below the bars.
 */
function BandCursor({ count, points, top, width, height }: BandCursorProps) {
  const x = points?.[0]?.x;

  if (x === undefined || !count || !width) {
    return null;
  }

  const bandWidth = width / count;

  return (
    <ZIndexLayer zIndex={DefaultZIndexes.cursorRectangle}>
      <rect
        x={x - bandWidth / 2}
        y={top}
        width={bandWidth}
        height={height}
        fill="var(--text-default)"
        fillOpacity={0.05}
        pointerEvents="none"
      />
    </ZIndexLayer>
  );
}

/** Reports the plot area's position, so annotation markers can be placed over the buckets. */
function PlotAreaReporter({ onChange }: { onChange: (area: PlotArea) => void }) {
  const area = usePlotArea();

  useEffect(() => {
    if (area) {
      onChange({ x: area.x, y: area.y, width: area.width, height: area.height });
    }
  }, [area?.x, area?.y, area?.width, area?.height]);

  return null;
}

interface PlotAreaStore {
  get: () => PlotArea | null;
  set: (area: PlotArea) => void;
  subscribe: (listener: () => void) => () => void;
}

/**
 * Holds the plot area outside React state. Recharts re-registers its axes whenever the chart
 * re-renders, which resets an auto-width y axis and moves the plot area again. If a move
 * re-rendered the chart, the two would loop. Here a move only re-renders the marker overlay.
 */
function createPlotAreaStore(): PlotAreaStore {
  let area: PlotArea | null = null;
  const listeners = new Set<() => void>();

  return {
    get: () => area,
    set: next => {
      if (
        area &&
        area.x === next.x &&
        area.y === next.y &&
        area.width === next.width &&
        area.height === next.height
      ) {
        return;
      }

      area = next;
      listeners.forEach(listener => {
        listener();
      });
    },
    subscribe: listener => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** Places annotation markers over their buckets, following the plot area as it moves. */
function AnnotationMarkersOverlay({
  store,
  annotations,
  timestamps,
  onClick,
  onMoreClick,
}: {
  store: PlotAreaStore;
  annotations: ChartAnnotation[];
  timestamps: number[];
  onClick?: (annotations: ChartAnnotation[]) => void;
  onMoreClick?: (annotations: ChartAnnotation[]) => void;
}) {
  const plotArea = useSyncExternalStore(store.subscribe, store.get, store.get);

  const markers = useMemo(() => {
    if (!plotArea || !timestamps.length) {
      return [];
    }

    const groups = new Map<number, AnnotationMarker>();

    for (const annotation of annotations) {
      const index = getChartBucketIndex(timestamps, annotation.markerDate || annotation.date);

      if (index < 0) {
        continue;
      }

      const x = Math.round(plotArea.x + (plotArea.width * (index + 0.5)) / timestamps.length);
      const group = groups.get(x);

      if (group) {
        group.annotations.push(annotation);
      } else {
        groups.set(x, { annotations: [annotation], x, y: plotArea.y + plotArea.height });
      }
    }

    return [...groups.values()];
  }, [annotations, plotArea, timestamps]);

  if (!markers.length) {
    return null;
  }

  return <ChartAnnotationMarkers markers={markers} onClick={onClick} onMoreClick={onMoreClick} />;
}

function BarChartComponent({
  chartData,
  renderXLabel,
  renderYLabel,
  unit,
  chartType,
  showChartToggle,
  stacked = false,
  grouped = false,
  minDate,
  maxDate: _maxDate,
  currency,
  formatValue,
  onBarClick,
  animationDuration = DEFAULT_ANIMATION_DURATION,
  hiddenLabels,
  onLegendClick,
  legendActions,
  annotations,
  onAnnotationClick,
  onAnnotationMoreClick,
  ...props
}: BarChartProps) {
  const { locale } = useLocale();
  const [savedChartType, setSavedChartType] = useChartType();
  const isControlled = chartType !== undefined;
  const showToggle = showChartToggle ?? !isControlled;
  const activeChartType = chartType ?? (showToggle ? savedChartType : undefined);
  const [legendHidden, setLegendHidden] = useState<Set<string>>(() => new Set());
  const [plotAreaStore] = useState(createPlotAreaStore);
  // Touch has no hover, so the first tap on a bar shows its tooltip and a second tap drills in.
  const tappedTimeRef = useRef<number | null>(null);
  const datasets = useMemo(() => {
    const all = chartData?.datasets ?? [];

    // A dataset that names its type, such as a previous-period line, keeps it.
    return activeChartType
      ? all.map(dataset =>
          dataset.type ? dataset : { ...getChartTypeStyle(activeChartType), ...dataset },
        )
      : all;
  }, [chartData, activeChartType]);
  const focusLabel = chartData?.focusLabel;

  // One row per time bucket, with each dataset's value under its series key.
  const rows = useMemo(() => {
    const length = Math.max(0, ...datasets.map(({ data }) => data?.length ?? 0));
    const { add, start } = (unit && DATE_FUNCTIONS[unit]) || {};

    return Array.from({ length }, (_, index) => {
      const point = datasets[0]?.data?.[index];
      const ts =
        minDate && add
          ? add(start(minDate), index).getTime()
          : new Date((point as any)?.x ?? index).getTime();
      const row: Record<string, number | null> = { ts, index };

      datasets.forEach(({ data }, k) => {
        row[`s${k}`] = getPointValue(data?.[index]);
      });

      return row;
    });
  }, [datasets, unit, minDate]);

  const series: Series[] = useMemo(
    () =>
      datasets
        .map((dataset, index) => {
          const label = dataset.label ?? '';
          const hidden =
            !!hiddenLabels?.has(label) ||
            (focusLabel ? label !== focusLabel : false) ||
            legendHidden.has(label);

          return { key: `s${index}`, index, dataset, hidden };
        })
        // Lower order is drawn on top, so it renders last.
        .sort((a, b) => (b.dataset.order ?? 0) - (a.dataset.order ?? 0)),
    [datasets, hiddenLabels, focusLabel, legendHidden],
  );

  const config: ChartConfig = useMemo(
    () =>
      Object.fromEntries(
        series.map(({ key, dataset }) => [
          key,
          { label: dataset.label, color: dataset.swatchColor || getDatasetColor(dataset) },
        ]),
      ),
    [series],
  );

  const bars = series.filter(({ dataset }) => dataset.type !== 'line');
  // Unstacked, ungrouped bars overlap in each bucket (e.g. visitors in front of views), so each
  // one gets its own hidden x axis and is drawn the full width of the bucket.
  const overlapBars = !stacked && !grouped && bars.length > 1;

  const legendItems: LegendItem[] = datasets
    .filter(({ label }) => label)
    .map(dataset => ({
      text: dataset.label,
      color: dataset.swatchColor || getDatasetColor(dataset),
      hidden: series.find(s => s.dataset === dataset)?.hidden,
    }));

  const handleLegendClick = ({ text }: LegendItem, event?: MouseEvent) => {
    // Ctrl/⌘/Alt-click shows only this item, or shows everything again if it already is the only one.
    if (event && (event.ctrlKey || event.metaKey || event.altKey)) {
      const isSolo = legendItems.every(item => (item.text === text) === !item.hidden);
      const nextHidden = new Set(
        isSolo ? [] : legendItems.map(item => item.text).filter(label => label !== text),
      );

      if (onLegendClick) {
        for (const { text: label } of legendItems) {
          const willBeHidden = nextHidden.has(label);

          if (!!hiddenLabels?.has(label) !== willBeHidden) {
            onLegendClick(label, willBeHidden);
          }
        }
      } else {
        setLegendHidden(nextHidden);
      }

      return;
    }

    if (onLegendClick) {
      onLegendClick(text, !hiddenLabels?.has(text));
      return;
    }

    setLegendHidden(prev => {
      const next = new Set(prev);

      if (!next.delete(text)) {
        next.add(text);
      }

      return next;
    });
  };

  const handleClick = useCallback(
    (state: MouseHandlerDataParam, event: any) => {
      // Null when the click misses every bucket (Number(null) would be bucket 0).
      const activeIndex = state?.activeTooltipIndex;
      const index = activeIndex === null || activeIndex === undefined ? NaN : Number(activeIndex);

      if (!onBarClick || !minDate || !unit || !Number.isInteger(index) || index < 0) {
        tappedTimeRef.current = null;
        return;
      }

      // Buckets are generated from minDate, so the index gives the bar's date.
      const { add, start } = DATE_FUNCTIONS[unit];
      const date = add(start(minDate), index);

      if (isTouch(event?.nativeEvent) && tappedTimeRef.current !== date.getTime()) {
        tappedTimeRef.current = date.getTime();
        return;
      }

      tappedTimeRef.current = null;
      onBarClick(date);
    },
    [onBarClick, minDate, unit],
  );

  const timestamps = useMemo(() => rows.map(({ ts }) => ts), [rows]);

  const xLabel = useMemo(
    () => renderXLabel ?? renderDateLabels(unit, locale),
    [renderXLabel, unit, locale],
  );

  const formatTooltipValue = (value: number) =>
    currency ? formatLongCurrency(value, currency) : (formatValue ?? formatLongNumber)(value);

  return (
    <Chart
      {...props}
      controls={
        showToggle ? (
          <ChartTypeToggle value={activeChartType ?? savedChartType} onChange={setSavedChartType} />
        ) : undefined
      }
      legendItems={legendItems}
      onLegendItemClick={handleLegendClick}
      legendActions={legendActions}
      overlay={
        annotations?.length ? (
          <AnnotationMarkersOverlay
            store={plotAreaStore}
            annotations={annotations}
            timestamps={timestamps}
            onClick={onAnnotationClick}
            onMoreClick={onAnnotationMoreClick}
          />
        ) : null
      }
    >
      <ChartContainer
        config={config}
        style={{ width: '100%', height: '100%', aspectRatio: 'auto' }}
      >
        <ComposedChart
          data={rows}
          barCategoryGap="10%"
          onClick={onBarClick ? handleClick : undefined}
          style={onBarClick ? { cursor: 'pointer' } : undefined}
        >
          <defs>
            {series
              .filter(({ dataset }) => dataset.type === 'line' && dataset.fill)
              .map(({ key, dataset }) => {
                const color = colord(dataset.borderColor || getDatasetColor(dataset)).alpha(1);

                return (
                  <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color.toRgbString()} stopOpacity={0.22} />
                    <stop offset="100%" stopColor={color.toRgbString()} stopOpacity={0.02} />
                  </linearGradient>
                );
              })}
          </defs>
          <CartesianGrid vertical={false} />
          <XAxis
            xAxisId={MAIN_AXIS}
            dataKey="ts"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={16}
            interval="preserveStartEnd"
            tickFormatter={(ts: number) => xLabel(String(ts), 0, [{ value: ts }])}
          />
          {overlapBars &&
            bars.map(({ key }) => <XAxis key={key} xAxisId={key} dataKey="ts" hide />)}
          <YAxis
            tickLine={false}
            axisLine={false}
            width="auto"
            domain={[0, 'auto']}
            tickFormatter={(value: number) =>
              String((renderYLabel ?? renderNumberLabels)(String(value), 0, []))
            }
          />
          <ChartTooltip
            cursor={<BandCursor count={rows.length} />}
            content={
              <ChartTooltipContent
                labelFormatter={(_, payload) => {
                  const ts = payload?.[0]?.payload?.ts;

                  return ts ? formatDate(new Date(ts), dateFormats[unit], locale) : null;
                }}
                formatter={(value, name, item) => (
                  <ChartTooltipRow
                    color={config[item.dataKey as string]?.color ?? item.color}
                    label={config[item.dataKey as string]?.label ?? name}
                    value={formatTooltipValue(Number(value ?? 0))}
                  />
                )}
              />
            }
          />
          {series.map(({ key, dataset, hidden }) => {
            const name = dataset.label || key;
            const color = getDatasetColor(dataset);

            if (dataset.type === 'line') {
              const lineProps = {
                xAxisId: MAIN_AXIS,
                dataKey: key,
                name,
                hide: hidden,
                type: dataset.tension ? ('monotone' as const) : ('linear' as const),
                stroke: dataset.borderColor || color,
                strokeWidth: dataset.borderWidth ?? 2,
                strokeDasharray: dataset.borderDash?.join(' '),
                dot: dataset.pointRadius
                  ? { r: dataset.pointRadius, strokeWidth: 0, fill: dataset.borderColor || color }
                  : false,
                activeDot: { r: (dataset.pointRadius ?? 2) + 2 },
                animationDuration,
              };

              return dataset.fill ? (
                <Area key={key} {...lineProps} fill={`url(#fill-${key})`} />
              ) : (
                <Line key={key} {...lineProps} />
              );
            }

            const fill = color;
            const stroke = dataset.borderColor || color;

            return (
              <Bar
                key={key}
                xAxisId={overlapBars ? key : MAIN_AXIS}
                dataKey={key}
                name={name}
                hide={hidden}
                stackId={stacked ? 'stack' : undefined}
                fill={fill}
                stroke={stroke}
                strokeWidth={dataset.borderWidth ?? 0}
                strokeDasharray={dataset.borderDash?.join(' ')}
                activeBar={{
                  fill: dataset.hoverBackgroundColor || fill,
                  stroke: dataset.hoverBorderColor || stroke,
                }}
                animationDuration={animationDuration}
              />
            );
          })}
          {annotations?.length ? <PlotAreaReporter onChange={plotAreaStore.set} /> : null}
        </ComposedChart>
      </ChartContainer>
    </Chart>
  );
}

// Click events are PointerEvents in current browsers. Older ones only say whether the device
// can hover.
function isTouch(event?: { pointerType?: string }) {
  if (event?.pointerType) {
    return event.pointerType === 'touch';
  }

  return typeof window !== 'undefined' && window.matchMedia?.('(hover: none)').matches;
}

export const BarChart = memo(BarChartComponent);

BarChart.displayName = 'BarChart';
