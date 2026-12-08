import { useTheme } from '@umami/react-zen';
import { colord } from 'colord';
import { useCallback, useMemo } from 'react';
import type { WebsiteMetricId } from '@/app/(main)/websites/[websiteId]/WebsiteMetricsBar';
import { BarChart } from '@/components/charts/BarChart';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import {
  useDateRange,
  useLocale,
  useMessages,
  useTimezone,
  useWebsiteStatsSeriesQuery,
} from '@/components/hooks';
import type { WebsiteStatsSeriesRow } from '@/components/hooks/queries/useWebsiteStatsSeriesQuery';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import { renderDateLabels, renderNumberLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import {
  alignCompareSeries,
  DATE_FORMATS,
  formatDate,
  generateTimeSeries,
  minDate,
} from '@/lib/date';
import { formatLongNumber, formatShortTime } from '@/lib/format';

const getMetricValue: Record<WebsiteMetricId, (row: WebsiteStatsSeriesRow) => number> = {
  visitors: row => row.visitors,
  visits: row => row.visits,
  pageviews: row => row.pageviews,
  bounceRate: row => (row.visits ? (Math.min(row.visits, row.bounces) / row.visits) * 100 : 0),
  visitDuration: row => (row.visits ? row.totaltime / row.visits : 0),
};

const formatMetricValue: Record<WebsiteMetricId, (n: number) => string> = {
  visitors: formatLongNumber,
  visits: formatLongNumber,
  pageviews: formatLongNumber,
  bounceRate: n => `${Math.round(n)}%`,
  visitDuration: n => formatShortTime(Math.round(n), ['m', 's'], ' '),
};

/**
 * One metric for the current and previous periods: a pair of bars per time bucket, or two lines.
 * The previous period is drawn as a ghost (faint and dashed) behind the current one.
 */
export function CompareChart({
  websiteId,
  metric,
  chartType = 'bar',
}: {
  websiteId: string;
  metric: WebsiteMetricId;
  chartType?: ChartType;
}) {
  const { t, labels } = useMessages();
  const { theme } = useTheme();
  const { locale, dateLocale } = useLocale();
  const { timezone, fromUtc } = useTimezone();
  const { dateRange, dateCompare } = useDateRange({ timezone });
  const { startDate, endDate, unit, value } = dateRange;
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);
  const { data, isLoading, isFetching, error } = useWebsiteStatsSeriesQuery({
    websiteId,
    compare: dateCompare?.compare,
  });

  const chartData = useMemo(() => {
    if (!data) {
      return { datasets: [] };
    }

    const toPoints = (rows: WebsiteStatsSeriesRow[]) =>
      rows.map(row => ({ x: row.x, y: getMetricValue[metric](row) }));

    // The comparison stops at the current bucket; later buckets have nothing to compare against.
    const compareEndDate = minDate(fromUtc(new Date()), endDate);
    const previous = data.compare
      ? alignCompareSeries(
          toPoints(data.compare.series),
          fromUtc(new Date(data.compare.startDate)),
          startDate,
          compareEndDate,
          unit,
        )
      : [];

    const primary = colord(colors.theme.primary);
    const ghostColor = primary.alpha(0.6).toRgbString();
    const current = generateTimeSeries(toPoints(data.series), startDate, endDate, unit, dateLocale);

    if (chartType === 'line') {
      // Empty buckets are zero up to now, and left off after it so the line stops at today.
      const cutoff = formatDate(compareEndDate, DATE_FORMATS[unit], dateLocale);

      return {
        datasets: [
          {
            type: 'line' as const,
            label: t(labels.current),
            data: current.map(point => ({
              ...point,
              y: point.y ?? (point.x <= cutoff ? 0 : null),
            })),
            borderColor: colors.chart.visitors.borderColor,
            backgroundColor: colors.chart.visitors.backgroundColor,
            borderWidth: 2,
            tension: 0.3,
            pointRadius: 2,
            fill: true,
            order: 1,
          },
          {
            type: 'line' as const,
            label: t(labels.previous),
            data: generateTimeSeries(previous, startDate, endDate, unit, dateLocale),
            borderColor: ghostColor,
            borderWidth: 2,
            borderDash: [4, 3],
            tension: 0.3,
            pointRadius: 0,
            order: 2,
          },
        ],
      };
    }

    return {
      datasets: [
        {
          type: 'bar' as const,
          label: t(labels.current),
          data: current,
          borderWidth: 1,
          ...colors.chart.visitors,
          // Higher order is drawn first, which puts the current period on the left of each pair.
          order: 2,
        },
        {
          // A faint fill with a dashed outline.
          type: 'bar' as const,
          label: t(labels.previous),
          data: generateTimeSeries(previous, startDate, endDate, unit, dateLocale),
          backgroundColor: primary.alpha(0.08).toRgbString(),
          hoverBackgroundColor: primary.alpha(0.16).toRgbString(),
          borderColor: ghostColor,
          hoverBorderColor: primary.alpha(0.9).toRgbString(),
          borderWidth: 1,
          borderDash: [4, 3],
          swatchColor: primary.alpha(0.4).toRgbString(),
          order: 1,
        },
      ],
    };
  }, [data, metric, chartType, startDate, endDate, unit, dateLocale, colors, fromUtc]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  const renderYLabel = useCallback(
    (label: string) =>
      metric === 'visitors' || metric === 'visits' || metric === 'pageviews'
        ? renderNumberLabels(label)
        : formatMetricValue[metric](Number(label)),
    [metric],
  );

  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <BarChart
      key={value}
      chartData={chartData}
      grouped={true}
      unit={unit}
      minDate={startDate}
      maxDate={endDate}
      renderXLabel={renderXLabel}
      renderYLabel={renderYLabel}
      formatValue={formatMetricValue[metric]}
      height="400px"
      loading={isPending}
    />
  );
}
