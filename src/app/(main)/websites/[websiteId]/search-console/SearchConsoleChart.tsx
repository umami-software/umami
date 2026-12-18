import { useTheme } from '@umami/react-zen';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { SearchConsoleRow } from '@/components/hooks';
import { useLocale } from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FUNCTIONS, generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

export type SearchConsoleMetric = 'clicks' | 'impressions' | 'ctr' | 'position';

type DailyRow = Pick<SearchConsoleRow, 'key' | 'clicks' | 'impressions' | 'ctr' | 'position'>;

export interface SearchConsoleChartProps {
  /** One row per day, keyed by YYYY-MM-DD. */
  rows: DailyRow[];
  minDate: Date;
  maxDate: Date;
  unit: 'day' | 'week' | 'month';
  metrics: SearchConsoleMetric[];
}

/** Aggregate daily GSC rows without averaging already-averaged metrics. */
function bucket(rows: DailyRow[], unit: 'day' | 'week' | 'month', metric: SearchConsoleMetric) {
  const start = DATE_FUNCTIONS[unit].start;

  const totals = new Map<
    string,
    {
      clicks: number;
      impressions: number;
      positionImpressions: number;
      weightedPosition: number;
    }
  >();

  for (const row of rows) {
    const x = format(start(new Date(`${row.key}T00:00:00`)), "yyyy-MM-dd'T'HH:mm:ss");

    const current = totals.get(x) || {
      clicks: 0,
      impressions: 0,
      positionImpressions: 0,
      weightedPosition: 0,
    };

    current.clicks += row.clicks;
    current.impressions += row.impressions;

    if (row.position !== null) {
      current.weightedPosition += row.position * row.impressions;
      current.positionImpressions += row.impressions;
    }

    totals.set(x, current);
  }

  return [...totals].map(([x, total]) => {
    let y: number | null = 0;

    if (metric === 'clicks') {
      y = total.clicks;
    }

    if (metric === 'impressions') {
      y = total.impressions;
    }

    if (metric === 'ctr') {
      y = total.impressions ? total.clicks / total.impressions : 0;
    }

    if (metric === 'position') {
      y = total.positionImpressions ? total.weightedPosition / total.positionImpressions : null;
    }

    return { x, y };
  });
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
  const { locale, dateLocale } = useLocale();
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
          data: generateTimeSeries(
            bucket(rows, chartUnit, metric),
            minDate,
            maxDate,
            chartUnit,
            dateLocale,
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
    [rows, chartUnit, minDate, maxDate, dateLocale, metrics, t],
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

  const renderXLabel = useCallback(renderDateLabels(chartUnit, locale), [chartUnit, locale]);

  return (
    <BarChart
      chartData={chartData}
      additionalScales={additionalScales}
      unit={chartUnit}
      fitSinglePeriod
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      formatValue={(value, dataset) =>
        dataset?.yAxisID === 'y1' ? `${(value * 100).toFixed(1)}%` : formatLongNumber(value)
      }
      multiTooltip
      tooltipMode="index"
      tooltipIntersect={false}
      height="400px"
    />
  );
}
