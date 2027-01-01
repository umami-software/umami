import { useCallback, useMemo } from 'react';
import { BarChart, type BarChartProps } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import {
  useChartType,
  useLocale,
  useMessages,
  useThemeColors,
  useTimezone,
} from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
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
  chartType,
  showChartToggle,
  ...props
}: PageviewsChartProps) {
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const { fromUtc } = useTimezone();
  const { colors } = useThemeColors();
  const [savedChartType] = useChartType();
  const showToggle = showChartToggle ?? chartType === undefined;
  const activeChartType: ChartType = chartType ?? (showToggle ? savedChartType : 'bar');

  const chartData: any = useMemo(() => {
    if (!data) return;

    const isLine = activeChartType === 'line';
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
  }, [data, locale, dateLocale, minDate, maxDate, unit, activeChartType, colors, fromUtc]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <BarChart
      {...props}
      chartData={chartData}
      chartType={activeChartType}
      showChartToggle={showToggle}
      unit={unit}
      minDate={minDate}
      maxDate={maxDate}
      renderXLabel={renderXLabel}
      height="400px"
    />
  );
}
