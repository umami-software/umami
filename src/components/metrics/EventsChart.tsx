import { colord } from 'colord';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart, type BarChartProps } from '@/components/charts/BarChart';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import {
  useBarDrillDown,
  useChartType,
  useDateRange,
  useLocale,
  useTimezone,
  useWebsiteEventsSeriesQuery,
} from '@/components/hooks';
import { renderDateLabels } from '@/lib/charts';
import { hex6 } from '@/lib/colors';
import { CHART_COLORS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';

export interface EventsChartProps extends BarChartProps {
  websiteId: string;
  focusLabel?: string;
  limit?: number;
  allowBarDrill?: boolean;
}

export function EventsChart({
  websiteId,
  focusLabel,
  limit,
  allowBarDrill,
  chartType,
  showChartToggle,
}: EventsChartProps) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone: timezone });
  const handleBarClick = useBarDrillDown(unit, allowBarDrill);
  const { locale, dateLocale } = useLocale();
  const [savedChartType] = useChartType();
  const showToggle = showChartToggle ?? chartType === undefined;
  const activeChartType = chartType ?? (showToggle ? savedChartType : 'bar');
  const isLine = activeChartType === 'line';
  const { data, isLoading, isFetching, error } = useWebsiteEventsSeriesQuery(websiteId, {
    limit,
  });
  const [label, setLabel] = useState<string>(focusLabel);
  const [hiddenLabels, setHiddenLabels] = useState<Set<string>>(() => new Set());

  const handleLegendClick = useCallback((legendLabel: string, willBeHidden: boolean) => {
    setHiddenLabels(prev => {
      const next = new Set(prev);
      if (willBeHidden) next.add(legendLabel);
      else next.delete(legendLabel);
      return next;
    });
  }, []);

  const chartData: any = useMemo(() => {
    if (!data) return;

    const map = (data as any[]).reduce((obj, { x, t, y }) => {
      if (!obj[x]) {
        obj[x] = [];
      }

      obj[x].push({ x: t, y });

      return obj;
    }, Object.create(null));

    if (!map || Object.keys(map).length === 0) {
      return {
        datasets: [
          {
            data: generateTimeSeries([], startDate, endDate, unit, dateLocale),
            lineTension: 0,
            borderWidth: 1,
          },
        ],
      };
    } else {
      const colorByKey: Record<string, string> = Object.create(null);
      const used = new Set<string>();
      const hashOf = Object.fromEntries(
        Object.keys(map).map(key => [key, parseInt(hex6(key), 16)]),
      );
      const orderedKeys = [...Object.keys(map)].sort((a, b) => hashOf[a] - hashOf[b]);
      for (const key of orderedKeys) {
        const start = (hashOf[key] >>> 4) % CHART_COLORS.length;
        let chosen = CHART_COLORS[start];
        for (let i = 0; i < CHART_COLORS.length; i++) {
          const candidate = CHART_COLORS[(start + i) % CHART_COLORS.length];
          if (!used.has(candidate)) {
            chosen = candidate;
            break;
          }
        }
        used.add(chosen);
        colorByKey[key] = chosen;
      }

      return {
        datasets: Object.keys(map).map(key => {
          const color = colord(colorByKey[key]);
          const points = generateTimeSeries(map[key], startDate, endDate, unit, dateLocale);
          return {
            label: key,
            data: isLine ? points.map(point => ({ ...point, y: point.y ?? 0 })) : points,
            lineTension: 0,
            backgroundColor: color.alpha(0.6).toRgbString(),
            borderColor: color.alpha(isLine ? 0.9 : 0.7).toRgbString(),
            ...(isLine ? {} : { borderWidth: 1 }),
          };
        }),
        focusLabel,
      };
    }
  }, [data, startDate, endDate, unit, dateLocale, focusLabel, isLine]);

  useEffect(() => {
    if (label !== focusLabel) {
      setLabel(focusLabel);
    }
  }, [focusLabel]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <BarChart
      chartData={chartData}
      chartType={activeChartType}
      showChartToggle={showToggle}
      minDate={startDate}
      maxDate={endDate}
      unit={unit}
      stacked={true}
      renderXLabel={renderXLabel}
      height="400px"
      hiddenLabels={hiddenLabels}
      onLegendClick={handleLegendClick}
      onBarClick={handleBarClick}
      loading={isPending}
    />
  );
}
