import { colord } from 'colord';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import {
  useBarDrillDown,
  useChartType,
  useLocale,
  useMessages,
  useThemeColors,
} from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS } from '@/lib/constants';
import { DATE_FORMATS, DATE_FUNCTIONS, formatDate, generateTimeSeries } from '@/lib/date';

export interface RevenueChartProps {
  data?: { x: string; t: string; y: number; count: number }[];
  /** Revenue (`y`) or orders (`count`). Both add up across events and over time. */
  metric?: 'sum' | 'count';
  mode?: 'period' | 'cumulative';
  chartType?: ChartType;
  showChartToggle?: boolean;
  loading?: boolean;
  unit: string;
  minDate: Date;
  maxDate: Date;
  currency: string;
  allowBarDrill?: boolean;
}

export function RevenueChart({
  data: rows,
  metric = 'sum',
  mode = 'period',
  chartType,
  showChartToggle,
  loading = false,
  unit,
  minDate,
  maxDate,
  currency,
  allowBarDrill,
}: RevenueChartProps) {
  const { t, labels } = useMessages();
  const handleBarClick = useBarDrillDown(unit, allowBarDrill);
  const { locale, dateLocale } = useLocale();
  const { colors } = useThemeColors();
  const [savedChartType] = useChartType();
  const isCumulative = mode === 'cumulative';
  const showToggle = !isCumulative && (showChartToggle ?? chartType === undefined);
  const activeChartType: ChartType = chartType ?? (showToggle ? savedChartType : 'bar');

  const isOrders = metric === 'count';
  // Postgres returns revenue as a decimal string, which would be joined instead of added.
  const data = useMemo(
    () => rows?.map(({ x, t, y, count }) => ({ x, t, y: Number(isOrders ? count : y) })),
    [rows, isOrders],
  );

  const chartData: any = useMemo(() => {
    if (!data?.length) return { datasets: [] };

    if (isCumulative) {
      const cumulativeMaxDate = maxDate > new Date() ? new Date() : maxDate;
      const cutoff = formatDate(cumulativeMaxDate, DATE_FORMATS[unit], dateLocale);
      const bucketDates = getBucketDates(minDate, maxDate, unit, dateLocale);
      const totals = data.reduce(
        (obj, { t, y }) => {
          obj[t] = (obj[t] || 0) + y;
          return obj;
        },
        {} as Record<string, number>,
      );

      let total = 0;
      const timeseries = generateTimeSeries(
        Object.entries(totals).map(([x, y]) => ({ x, y })),
        minDate,
        maxDate,
        unit,
        dateLocale,
      ).map(point => {
        const d = point.d ?? bucketDates.get(point.x);

        if (point.x > cutoff) {
          return {
            ...point,
            d,
            y: null,
          };
        }

        total += point.y || 0;

        return {
          ...point,
          d,
          y: total,
        };
      });

      const color = colord(colors.theme.primary);

      return {
        datasets: [
          {
            type: 'line',
            label: t(isOrders ? labels.orders : labels.revenue),
            data: timeseries,
            backgroundColor: color.alpha(0.18).toRgbString(),
            borderColor: color.alpha(0.95).toRgbString(),
            borderWidth: 2,
            pointRadius: 2,
            tension: 0.25,
            fill: true,
          },
        ],
      };
    }

    const map = data.reduce(
      (obj, { x, t, y }) => {
        if (!obj[x]) obj[x] = [];
        obj[x].push({ x: t, y });
        return obj;
      },
      {} as Record<string, { x: string; y: number }[]>,
    );

    const isLine = activeChartType === 'line';

    return {
      datasets: Object.keys(map).map((key, index) => {
        const color = colord(CHART_COLORS[index % CHART_COLORS.length]);
        const points = generateTimeSeries(map[key], minDate, maxDate, unit, dateLocale);

        return {
          label: key,
          data: isLine ? points.map(point => ({ ...point, y: point.y ?? 0 })) : points,
          backgroundColor: color.alpha(0.6).toRgbString(),
          borderColor: color.alpha(isLine ? 0.9 : 0.7).toRgbString(),
          swatchColor: color.alpha(0.8).toRgbString(),
          ...(isLine ? {} : { borderWidth: 1 }),
        };
      }),
    };
  }, [
    data,
    minDate,
    maxDate,
    unit,
    dateLocale,
    isOrders,
    isCumulative,
    activeChartType,
    colors.theme.primary,
    t,
    labels.revenue,
    labels.orders,
  ]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <BarChart
      chartData={chartData}
      chartType={isCumulative ? undefined : activeChartType}
      showChartToggle={showToggle}
      loading={loading}
      unit={unit}
      minDate={minDate}
      maxDate={maxDate}
      currency={isOrders ? undefined : currency}
      stacked={!isCumulative}
      renderXLabel={renderXLabel}
      height="400px"
      onBarClick={handleBarClick}
    />
  );
}

function getBucketDates(minDate: Date, maxDate: Date, unit: string, locale: string) {
  const add = DATE_FUNCTIONS[unit].add;
  const start = DATE_FUNCTIONS[unit].start;
  const fmt = DATE_FORMATS[unit];
  const dates = new Map<string, Date>();

  let current = start(minDate);
  const end = start(maxDate);

  while (current <= end) {
    dates.set(formatDate(current, fmt, locale), current);
    current = add(current, 1);
  }

  return dates;
}
