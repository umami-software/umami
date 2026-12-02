import { useTheme } from '@umami/react-zen';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { SearchConsoleRow } from '@/components/hooks';
import { useLocale } from '@/components/hooks';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FORMATS, DATE_FUNCTIONS, formatDate, generateTimeSeries } from '@/lib/date';

type DailyRow = Pick<SearchConsoleRow, 'key' | 'clicks' | 'impressions'>;

export interface SearchConsoleChartProps {
  /** One row per day, keyed by YYYY-MM-DD. */
  rows: DailyRow[];
  minDate: Date;
  maxDate: Date;
  unit: string;
  chartType?: ChartType;
}

/** Sums daily rows into the chart's unit. Google has no data finer than a day. */
function bucket(rows: DailyRow[], unit: string, metric: 'clicks' | 'impressions') {
  const start = DATE_FUNCTIONS[unit].start;
  const totals = new Map<string, number>();

  for (const row of rows) {
    // Parsed as local midnight, so the day does not shift with the viewer's UTC offset.
    const x = format(start(new Date(`${row.key}T00:00:00`)), "yyyy-MM-dd'T'HH:mm:ss");
    totals.set(x, (totals.get(x) || 0) + row[metric]);
  }

  return [...totals].map(([x, y]) => ({ x, y }));
}

export function SearchConsoleChart({
  rows,
  minDate,
  maxDate,
  unit,
  chartType = 'bar',
}: SearchConsoleChartProps) {
  const t = useTranslations('searchConsole');
  const { theme } = useTheme();
  const { locale, dateLocale } = useLocale();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);
  const chartUnit = unit === 'minute' || unit === 'hour' ? 'day' : unit;

  const chartData: any = useMemo(() => {
    const isLine = chartType === 'line';
    const fmt = DATE_FORMATS[chartUnit];

    // Google reports a few days behind, so the line stops at the last day it has data for
    // rather than dropping to zero for days it has not published yet.
    const lastDay = rows
      .map(row => row.key)
      .sort()
      .at(-1);
    const cutoff = lastDay
      ? formatDate(
          DATE_FUNCTIONS[chartUnit].start(new Date(`${lastDay}T00:00:00`)),
          fmt,
          dateLocale,
        )
      : null;

    const toSeries = (metric: 'clicks' | 'impressions') => {
      const points = generateTimeSeries(
        bucket(rows, chartUnit, metric),
        minDate,
        maxDate,
        chartUnit,
        dateLocale,
      );

      if (!isLine) {
        return points;
      }

      return points.map(point => ({
        ...point,
        y: point.y ?? (cutoff && point.x <= cutoff ? 0 : null),
      }));
    };

    const seriesProps = isLine
      ? {
          type: 'line' as const,
          borderWidth: 2,
          tension: 0.3,
          pointRadius: 2,
          fill: true,
        }
      : {
          type: 'bar' as const,
          borderWidth: 1,
          barPercentage: 0.9,
          categoryPercentage: 0.9,
        };

    return {
      __id: Date.now(),
      datasets: [
        {
          ...seriesProps,
          label: t('clicks'),
          data: toSeries('clicks'),
          ...colors.chart.visitors,
          order: 1,
        },
        {
          ...seriesProps,
          label: t('impressions'),
          data: toSeries('impressions'),
          ...colors.chart.views,
          order: 2,
        },
      ],
    };
  }, [rows, chartUnit, chartType, minDate, maxDate, dateLocale, colors, t]);

  const renderXLabel = useCallback(renderDateLabels(chartUnit, locale), [chartUnit, locale]);

  return (
    <BarChart
      chartData={chartData}
      unit={chartUnit}
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      height="400px"
    />
  );
}
