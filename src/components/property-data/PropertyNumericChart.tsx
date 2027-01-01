'use client';
import { Column, Heading } from '@umami/react-zen';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton, MetricsBarSkeleton } from '@/components/common/LoadingSkeletons';
import {
  useDateRange,
  useLocale,
  useMessages,
  usePropertyNumericSeriesQuery,
  usePropertyNumericStatsQuery,
  useThemeColors,
  useTimezone,
} from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { renderDateLabels } from '@/lib/charts';
import { generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import type { PropertyFilter } from '@/lib/types';

// Property values can be fractions, stored with up to 4 decimals, which formatLongNumber rounds off.
function formatPropertyValue(value: number) {
  return value < 1000 ? `${Number(value.toFixed(4))}` : formatLongNumber(value);
}

export function PropertyNumericChart({
  source,
  websiteId,
  propertyName,
  propertyFilters = [],
  eventName,
}: {
  source: PropertyDataSource;
  websiteId: string;
  propertyName: string;
  propertyFilters?: PropertyFilter[];
  eventName?: string;
}) {
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });
  const { locale, dateLocale } = useLocale();
  const { colors } = useThemeColors();

  const sumQuery = usePropertyNumericSeriesQuery(
    source,
    websiteId,
    propertyName,
    'sum',
    propertyFilters,
    eventName,
  );
  const avgQuery = usePropertyNumericSeriesQuery(
    source,
    websiteId,
    propertyName,
    'avg',
    propertyFilters,
    eventName,
  );
  const statsQuery = usePropertyNumericStatsQuery(
    source,
    websiteId,
    propertyName,
    propertyFilters,
    eventName,
  );

  const sumRows = useMemo(
    () => (sumQuery.data as { t: string; y: number }[] | undefined) ?? [],
    [sumQuery.data],
  );
  const avgRows = useMemo(
    () => (avgQuery.data as { t: string; y: number }[] | undefined) ?? [],
    [avgQuery.data],
  );
  const stats = statsQuery.data;

  const chartData: any = useMemo(() => {
    if (!sumQuery.data && !avgQuery.data) return;

    return {
      datasets: [
        {
          label: t(labels.sum),
          data: generateTimeSeries(
            sumRows.map(({ t, y }) => ({ x: t, y })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          ...colors.chart.visitors,
        },
        {
          label: t(labels.average),
          data: generateTimeSeries(
            avgRows.map(({ t, y }) => ({ x: t, y })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          ...colors.chart.views,
        },
      ],
    };
  }, [
    avgQuery.data,
    avgRows,
    colors,
    dateLocale,
    endDate,
    labels.average,
    labels.sum,
    startDate,
    sumQuery.data,
    sumRows,
    t,
    unit,
  ]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <Column gap="4">
      <Heading size="base">{`${t(labels.property)}: ${propertyName}`}</Heading>
      <MetricsChartPanel
        metrics={
          <LoadingPanel
            data={stats}
            isLoading={sumQuery.isLoading || avgQuery.isLoading || statsQuery.isLoading}
            isFetching={sumQuery.isFetching || avgQuery.isFetching || statsQuery.isFetching}
            error={sumQuery.error || avgQuery.error || statsQuery.error}
            minHeight="100px"
            renderLoading={() => <MetricsBarSkeleton count={5} />}
          >
            <MetricsBar>
              <MetricCard
                label={t(labels.total)}
                value={stats?.total ?? 0}
                formatValue={formatPropertyValue}
              />
              <MetricCard
                label={t(labels.average)}
                value={stats?.average ?? 0}
                formatValue={formatPropertyValue}
              />
              <MetricCard
                label="Median"
                value={stats?.median ?? 0}
                formatValue={formatPropertyValue}
              />
              <MetricCard
                label={t(labels.max)}
                value={stats?.max ?? 0}
                formatValue={formatPropertyValue}
              />
              <MetricCard
                label={t(labels.min)}
                value={stats?.min ?? 0}
                formatValue={formatPropertyValue}
              />
            </MetricsBar>
          </LoadingPanel>
        }
      >
        <LoadingPanel
          isLoading={sumQuery.isLoading || avgQuery.isLoading || statsQuery.isLoading}
          error={sumQuery.error || avgQuery.error || statsQuery.error}
          minHeight="400px"
          renderLoading={() => <BlockSkeleton height={400} />}
        >
          {chartData && (
            <BarChart
              chartData={chartData}
              minDate={startDate}
              maxDate={endDate}
              unit={unit}
              stacked={false}
              formatValue={formatPropertyValue}
              renderXLabel={renderXLabel}
              height="400px"
            />
          )}
        </LoadingPanel>
      </MetricsChartPanel>
    </Column>
  );
}
