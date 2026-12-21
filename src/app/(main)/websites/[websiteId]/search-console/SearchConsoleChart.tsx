import { useTheme } from '@umami/react-zen';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { SearchConsoleRow } from '@/components/hooks';
import { useLocale } from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { formatDate } from '@/lib/date';
import { bucketGscRows, generateGscTimeSeries } from '@/lib/google-search-console/chart';
import { formatLongNumber } from '@/lib/format';

export type SearchConsoleMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

type DailyRow = Pick<SearchConsoleRow, 'key' | 'clicks' | 'impressions' | 'ctr' | 'position'>;

export interface SearchConsoleChartProps {
  rows: DailyRow[];
  minDate: Date;
  maxDate: Date;
  unit: 'day' | 'week' | 'month';
  metrics: SearchConsoleMetric[];
}

const metricColors = {
  clicks: '#4285F4',
  impressions: '#673AB7',
  ctr: '#00897B',
  position: '#E37400',
} as const;

export function SearchConsoleChart({
  rows,
  minDate,
  maxDate,
  unit,
  metrics,
}: SearchConsoleChartProps) {
  const t = useTranslations('searchConsole');
  const { theme } = useTheme();
  const { locale } = useLocale();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);
  const chartUnit = unit;

  const chartData: any = useMemo(
    () => ({
      __id: Date.now(),
      datasets: metrics.map(metric => {
        const color = metricColors[metric];

        return {
          type: 'line',
          label: t(metric === 'position' ? 'averagePosition' : metric),
          data: generateGscTimeSeries(
            bucketGscRows(rows, chartUnit, metric),
            minDate,
            maxDate,
            chartUnit,
          ),
          yAxisID: metric === 'ctr' ? 'y1' : metric === 'position' ? 'y2' : 'y',
          borderColor: color,
          backgroundColor: color,
          borderWidth: 2.5,
          pointRadius: 0,
          pointHoverRadius: 4,
          tension: 0.25,
          fill: false,
          spanGaps: false,
        };
      }),
    }),
    [rows, chartUnit, minDate, maxDate, metrics, t],
  );

  const additionalScales = useMemo(
    () => ({
      y1: {
        type: 'linear',
        display: metrics.includes('ctr'),
        position: 'right',
        min: 0,
        max: 1,
        grid: { drawOnChartArea: false },
        ticks: {
          color: colors.chart.text,
          callback: (value: number) => `${Math.round(value * 100)}%`,
        },
      },
      y2: {
        type: 'linear',
        display: false,
        position: 'right',
        min: 0,
        max:
          Math.max(
            10,
            ...rows
              .map(row => row.position)
              .filter((position): position is number => position !== null),
          ) * 1.1,
        grid: { drawOnChartArea: false },
      },
    }),
    [metrics, colors, rows],
  );

  const renderDateLabel = useCallback(renderDateLabels(chartUnit, locale), [chartUnit, locale]);
  const renderXLabel = useCallback(
    (label: string, index: number, values: any[]) => {
      if (chartUnit === 'week') {
        return formatDate(new Date(values[index].value), 'PP', locale);
      }

      return renderDateLabel(label, index, values);
    },
    [chartUnit, locale, renderDateLabel],
  );

  return (
    <BarChart
      chartData={chartData}
      additionalScales={additionalScales}
      unit={chartUnit}
      fitSinglePeriod
      useDateCoordinates
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      formatValue={(value, dataset) =>
        dataset?.yAxisID === 'y1'
          ? `${(value * 100).toFixed(1)}%`
          : dataset?.yAxisID === 'y2'
            ? value.toFixed(1)
            : formatLongNumber(value)
      }
      multiTooltip
      tooltipMode="index"
      tooltipIntersect={false}
      height="400px"
    />
  );
}
