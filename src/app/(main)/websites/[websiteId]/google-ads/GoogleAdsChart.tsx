import { colord } from 'colord';
import { format } from 'date-fns';
import { useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import type { GoogleAdsRow } from '@/components/hooks';
import { useLocale, useThemeColors } from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS } from '@/lib/constants';
import { DATE_FUNCTIONS, generateTimeSeries } from '@/lib/date';
import { formatMetric, GOOGLE_ADS_METRICS, type GoogleAdsMetric, sumRows } from './format';

export interface GoogleAdsChartProps {
  /** One row per day, keyed by YYYY-MM-DD. */
  rows: GoogleAdsRow[];
  /** Optional daily rows segmented by series (e.g. conversion action), keyed by YYYY-MM-DD with `name` as the series label. */
  seriesRows?: GoogleAdsRow[];
  metric: GoogleAdsMetric;
  currency: string | null;
  minDate: Date;
  maxDate: Date;
  unit: string;
  chartType?: ChartType;
}

/**
 * The metric per chart unit. Google has no data finer than a day. Days are summed before a
 * ratio is taken, so a weekly CTR is the week's clicks over the week's impressions.
 */
function bucket(rows: GoogleAdsRow[], unit: string, metric: GoogleAdsMetric) {
  const start = DATE_FUNCTIONS[unit].start;
  const groups = new Map<string, GoogleAdsRow[]>();

  for (const row of rows) {
    // Parsed as local midnight, so the day does not shift with the viewer's UTC offset.
    const x = format(start(new Date(`${row.key}T00:00:00`)), "yyyy-MM-dd'T'HH:mm:ss");
    groups.set(x, [...(groups.get(x) ?? []), row]);
  }

  return [...groups].map(([x, group]) => ({
    x,
    // Fractional attribution leaves float noise when days are summed.
    y: Number((GOOGLE_ADS_METRICS[metric].get(sumRows(group)) ?? 0).toFixed(6)),
  }));
}

/**
 * Groups daily rows by series label (e.g. conversion action), dropping actions with no
 * contribution to the chosen metric and ordering largest first to match the table below.
 */
function groupSeries(rows: GoogleAdsRow[], metric: GoogleAdsMetric) {
  const byLabel = new Map<string, GoogleAdsRow[]>();

  for (const row of rows) {
    const label = row.name || row.parentKey || '';
    if (!label) continue;
    const list = byLabel.get(label);
    if (list) {
      list.push(row);
    } else {
      byLabel.set(label, [row]);
    }
  }

  return [...byLabel.entries()]
    .map(([label, group]) => ({
      label,
      rows: group,
      total: GOOGLE_ADS_METRICS[metric].get(sumRows(group)) ?? 0,
    }))
    .filter(series => series.total > 0)
    .sort((a, b) => b.total - a.total);
}

export function GoogleAdsChart({
  rows,
  seriesRows,
  metric,
  currency,
  minDate,
  maxDate,
  unit,
  chartType = 'bar',
}: GoogleAdsChartProps) {
  const t = useTranslations('ads');
  const { locale, dateLocale } = useLocale();
  const { colors } = useThemeColors();
  const chartUnit = unit === 'minute' || unit === 'hour' ? 'day' : unit;
  const isCount = GOOGLE_ADS_METRICS[metric].format === 'number';
  const isLine = chartType === 'line';

  const { chartData, isStacked } = useMemo(() => {
    const grouped = seriesRows?.length ? groupSeries(seriesRows, metric) : [];

    if (grouped.length > 0) {
      return {
        isStacked: grouped.length > 1,
        chartData: {
          __id: Date.now(),
          datasets: grouped.map(({ label, rows: groupRows }, index) => {
            const color = colord(CHART_COLORS[index % CHART_COLORS.length]);
            const points = generateTimeSeries(
              bucket(groupRows, chartUnit, metric),
              minDate,
              maxDate,
              chartUnit,
              dateLocale,
            );

            return {
              label,
              // Days with no activity are omitted by Google; fill them with zero so a line stays continuous.
              data: isLine ? points.map(point => ({ ...point, y: point.y ?? 0 })) : points,
              backgroundColor: color.alpha(0.6).toRgbString(),
              borderColor: color.alpha(isLine ? 0.9 : 0.7).toRgbString(),
              swatchColor: color.alpha(0.8).toRgbString(),
            };
          }),
        },
      };
    }

    const points = generateTimeSeries(
      bucket(rows, chartUnit, metric),
      minDate,
      maxDate,
      chartUnit,
      dateLocale,
    );

    return {
      isStacked: false,
      chartData: {
        __id: Date.now(),
        datasets: [
          {
            label: t(GOOGLE_ADS_METRICS[metric].label),
            // Days with no activity are omitted by Google; fill them with zero so a line stays continuous.
            data: isLine ? points.map(point => ({ ...point, y: point.y ?? 0 })) : points,
            ...colors.chart.visitors,
          },
        ],
      },
    };
  }, [rows, seriesRows, metric, chartUnit, isLine, minDate, maxDate, dateLocale, colors, t]);

  const renderXLabel = useCallback(renderDateLabels(chartUnit, locale), [chartUnit, locale]);
  const formatValue = useCallback(
    (value: number) => formatMetric(metric, value, currency, locale),
    [metric, currency, locale],
  );
  const renderYLabel = useCallback((label: string) => formatValue(+label), [formatValue]);

  return (
    <BarChart
      chartData={chartData}
      chartType={chartType}
      stacked={isStacked}
      unit={chartUnit}
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      // Counts keep the chart's default axis labels.
      renderYLabel={isCount ? undefined : renderYLabel}
      formatValue={formatValue}
      height="400px"
    />
  );
}
