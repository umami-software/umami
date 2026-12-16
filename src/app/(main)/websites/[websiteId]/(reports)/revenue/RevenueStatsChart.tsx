import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import {
  useBarDrillDown,
  useLocale,
  useMessages,
  useRevenueStatsSeriesQuery,
  useThemeColors,
  useTimezone,
} from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { DATE_FORMATS, formatDate, generateTimeSeries, minDate } from '@/lib/date';
import type { RevenueMetricId } from './RevenueMetricsBar';

export interface RevenueStatsChartProps {
  websiteId: string;
  metric: Extract<RevenueMetricId, 'average' | 'arpu' | 'unique_count'>;
  chartType: ChartType;
  unit: string;
  startDate: Date;
  endDate: Date;
  currency: string;
}

/**
 * A revenue total that can't be split by event or added up over time: averages, and customers, who
 * can buy more than once. It is drawn as one series, calculated separately for each time bucket.
 */
export function RevenueStatsChart({
  websiteId,
  metric,
  chartType,
  unit,
  startDate,
  endDate,
  currency,
}: RevenueStatsChartProps) {
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const { fromUtc } = useTimezone();
  const { colors } = useThemeColors();
  const handleBarClick = useBarDrillDown(unit, true);
  const { data, isLoading, isFetching, error } = useRevenueStatsSeriesQuery(websiteId, currency);
  const isPending = isLoading || isFetching;

  const label = {
    average: t(labels.aov),
    arpu: t(labels.arpu),
    unique_count: t(labels.uniqueCustomers),
  }[metric];

  const chartData = useMemo(() => {
    if (!data?.series.length) {
      return { datasets: [] };
    }

    const points = generateTimeSeries(
      data.series.map(row => ({ x: row.x, y: row[metric] })),
      startDate,
      endDate,
      unit,
      dateLocale,
    );
    // Empty buckets are zero up to now, and left off after it so the line stops at today.
    const cutoff = formatDate(
      minDate(fromUtc(new Date()), endDate),
      DATE_FORMATS[unit],
      dateLocale,
    );

    return {
      datasets: [
        {
          label,
          data:
            chartType === 'line'
              ? points.map(point => ({ ...point, y: point.y ?? (point.x <= cutoff ? 0 : null) }))
              : points,
          ...colors.chart.visitors,
          borderWidth: chartType === 'line' ? 2 : 1,
        },
      ],
    };
  }, [data, metric, label, chartType, startDate, endDate, unit, dateLocale, colors, fromUtc]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <BarChart
      chartData={chartData}
      chartType={chartType}
      loading={isPending}
      unit={unit}
      minDate={startDate}
      maxDate={endDate}
      currency={metric === 'unique_count' ? undefined : currency}
      renderXLabel={renderXLabel}
      height="400px"
      onBarClick={handleBarClick}
    />
  );
}
