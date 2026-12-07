import { useTheme } from '@umami/react-zen';
import { useCallback, useMemo } from 'react';
import { BarChart, type BarChartProps } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import { useLocale, useMessages, useTimezone } from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { getThemeColors } from '@/lib/colors';
import { DATE_FORMATS, formatDate, generateTimeSeries, minDate as getMinDate } from '@/lib/date';

export type { ChartType } from '@/components/charts/Chart';

export interface PageviewsChartProps extends BarChartProps {
  data: {
    pageviews: any[];
    sessions: any[];
    compare?: {
      pageviews: any[];
      sessions: any[];
    };
  };
  unit: string;
  chartType?: ChartType;
}

export function PageviewsChart({
  data,
  unit,
  minDate,
  maxDate,
  chartType = 'bar',
  ...props
}: PageviewsChartProps) {
  const { t, labels } = useMessages();
  const { theme } = useTheme();
  const { locale, dateLocale } = useLocale();
  const { fromUtc } = useTimezone();
  const { colors } = useMemo(() => getThemeColors(theme), [theme]);

  const chartData: any = useMemo(() => {
    if (!data) return;

    const isLine = chartType === 'line';
    const cutoff =
      isLine && maxDate
        ? formatDate(getMinDate(fromUtc(new Date()), maxDate), DATE_FORMATS[unit], dateLocale)
        : null;

    const toSeries = (series: any[]) => {
      const points = generateTimeSeries(series, minDate, maxDate, unit, dateLocale);

      if (!isLine) {
        return points;
      }

      return points.map(point => ({
        ...point,
        y: point.y ?? (!cutoff || point.x <= cutoff ? 0 : null),
      }));
    };

    return {
      __id: Date.now(),
      datasets: [
        {
          label: t(labels.visitors),
          data: toSeries(data.sessions),
          ...colors.chart.visitors,
          order: 3,
        },
        {
          label: t(labels.views),
          data: toSeries(data.pageviews),
          ...colors.chart.views,
          order: 4,
        },
        ...(data.compare
          ? [
              {
                type: 'line',
                label: `${t(labels.views)} (${t(labels.previous)})`,
                data: generateTimeSeries(
                  data.compare.pageviews,
                  minDate,
                  maxDate,
                  unit,
                  dateLocale,
                ),
                borderWidth: 2,
                backgroundColor: '#8601B0',
                borderColor: '#8601B0',
                order: 1,
              },
              {
                type: 'line',
                label: `${t(labels.visitors)} (${t(labels.previous)})`,
                data: generateTimeSeries(data.compare.sessions, minDate, maxDate, unit, dateLocale),
                borderWidth: 2,
                backgroundColor: '#f15bb5',
                borderColor: '#f15bb5',
                order: 2,
              },
            ]
          : []),
      ],
    };
  }, [data, locale, dateLocale, minDate, maxDate, unit, chartType, colors, fromUtc]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <BarChart
      {...props}
      chartData={chartData}
      chartType={chartType}
      unit={unit}
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      height="400px"
    />
  );
}
