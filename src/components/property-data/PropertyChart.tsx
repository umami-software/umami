'use client';
import { Column, Grid, Heading, Row, Skeleton } from '@umami/react-zen';
import { colord } from 'colord';
import { useCallback, useMemo } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { PieChart } from '@/components/charts/PieChart';
import { SECTION_GAP } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton } from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import {
  useDateRange,
  useLocale,
  useMessages,
  usePropertyArraySeriesQuery,
  usePropertySeriesQuery,
  useTimezone,
} from '@/components/hooks';
import type { PropertyDataSource } from '@/components/hooks/queries/usePropertyFieldsQuery';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';
import type { EventDataSeriesPoint, PropertyFilter } from '@/lib/types';
import { PropertyValuesTable } from './PropertyValuesTable';

export function PropertyChart({
  source,
  websiteId,
  propertyName,
  propertyFilters = [],
  eventName,
  seriesType = 'property',
}: {
  source: PropertyDataSource;
  websiteId: string;
  propertyName: string;
  propertyFilters?: PropertyFilter[];
  eventName?: string;
  seriesType?: 'property' | 'array';
}) {
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });
  const { locale, dateLocale } = useLocale();
  const propertySeriesQuery = usePropertySeriesQuery(
    source,
    websiteId,
    propertyName,
    propertyFilters,
    eventName,
    { enabled: seriesType === 'property' },
  );
  const arraySeriesQuery = usePropertyArraySeriesQuery(
    source,
    websiteId,
    propertyName,
    propertyFilters,
    eventName,
    { enabled: seriesType === 'array' },
  );
  const { data, isLoading, isFetching, error } =
    seriesType === 'array' ? arraySeriesQuery : propertySeriesQuery;

  const aggregated = useMemo(() => {
    if (!data) return [];
    const totals = data.reduce((obj: Record<string, number>, { x, y }) => {
      obj[x] = (obj[x] ?? 0) + y;
      return obj;
    }, {});
    return Object.entries(totals)
      .map(([value, total]) => ({ value, total: total as number }))
      .sort((a, b) => b.total - a.total);
  }, [data]);

  const valueLabels = useMemo(() => aggregated.map(({ value }) => value), [aggregated]);
  const colorMap = useMemo(
    () =>
      valueLabels.reduce(
        (obj, label, index) => {
          obj[label] = CHART_COLORS[index % CHART_COLORS.length];
          return obj;
        },
        {} as Record<string, string>,
      ),
    [valueLabels],
  );

  const chartData = useMemo(() => {
    if (!data) return;

    const map = data.reduce((obj: Record<string, EventDataSeriesPoint[]>, { x, t, y }) => {
      if (!obj[x]) obj[x] = [];
      obj[x].push({ x, t, y });
      return obj;
    }, {});

    if (!Object.keys(map).length) {
      return {
        datasets: [
          {
            data: generateTimeSeries([], startDate, endDate, unit, dateLocale),
            lineTension: 0,
            borderWidth: 1,
          },
        ],
      };
    }

    const keys = [
      ...valueLabels.filter(label => map[label]),
      ...Object.keys(map).filter(key => !valueLabels.includes(key)),
    ];

    return {
      datasets: keys.map((key, index) => {
        const color = colord(colorMap[key] || CHART_COLORS[index % CHART_COLORS.length]);
        return {
          label: key,
          data: generateTimeSeries(
            map[key].map(({ t, y }) => ({ x: t, y })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          lineTension: 0,
          backgroundColor: color.alpha(0.6).toRgbString(),
          borderColor: color.alpha(0.7).toRgbString(),
          borderWidth: 1,
        };
      }),
    };
  }, [data, startDate, endDate, unit, dateLocale, valueLabels, colorMap]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);
  const propertySum = useMemo(
    () => aggregated.reduce((sum, { total }) => sum + total, 0),
    [aggregated],
  );
  const tableData = useMemo(() => {
    if (!aggregated.length || propertySum === 0) return [];
    return aggregated.map(({ value, total }) => ({
      label: value,
      count: total,
      percent: 100 * (total / propertySum),
    }));
  }, [aggregated, propertySum]);
  const pieChartData = useMemo(() => {
    if (!aggregated.length) return null;
    return {
      labels: valueLabels,
      datasets: [
        {
          data: aggregated.map(({ total }) => total),
          backgroundColor: valueLabels.map(label => colorMap[label]),
          borderWidth: 0,
        },
      ],
    };
  }, [aggregated, valueLabels, colorMap]);

  return (
    <Column gap={SECTION_GAP}>
      <Column gap="4">
        <Heading size="base">{`${t(labels.property)}: ${propertyName}`}</Heading>
        <Panel>
          <LoadingPanel
            isLoading={isLoading}
            error={error}
            minHeight="400px"
            renderLoading={() => <BlockSkeleton height={400} />}
          >
            {chartData && (
              <BarChart
                chartData={chartData}
                minDate={startDate}
                maxDate={endDate}
                unit={unit}
                stacked={true}
                renderXLabel={renderXLabel}
                height="400px"
              />
            )}
          </LoadingPanel>
        </Panel>
      </Column>
      <LoadingPanel
        data={tableData}
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        minHeight="300px"
        renderLoading={() => (
          <Grid columns={{ base: '1fr', lg: '3fr 2fr' }} gap={SECTION_GAP} alignItems="start">
            <PropertyValuesTable title={propertyName} loading />
            <Panel>
              <Row justifyContent="center">
                <Skeleton style={{ width: 240, height: 240, borderRadius: 9999 }} />
              </Row>
            </Panel>
          </Grid>
        )}
      >
        <Grid columns={{ base: '1fr', lg: '3fr 2fr' }} gap={SECTION_GAP} alignItems="start">
          <PropertyValuesTable title={propertyName} data={tableData} />
          {pieChartData && (
            <Panel>
              <PieChart type="doughnut" chartData={pieChartData} />
            </Panel>
          )}
        </Grid>
      </LoadingPanel>
    </Column>
  );
}
