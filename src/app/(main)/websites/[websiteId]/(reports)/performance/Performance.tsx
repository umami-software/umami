'use client';
import {
  Column,
  DataColumn,
  DataTable,
  Field,
  FieldLabel,
  Row,
  Skeleton,
  Text,
} from '@umami/react-zen';
import { colord } from 'colord';
import { type ReactNode, useCallback, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { Badge } from '@/components/common/Badge';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import {
  useBarDrillDown,
  useChartType,
  useLoadingRows,
  useLocale,
  useMessages,
  usePerformanceChartQuery,
  usePerformanceMetricsQuery,
  usePerformanceStatsQuery,
} from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { UnitFilter } from '@/components/input/UnitFilter';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS, WEB_VITALS_THRESHOLDS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';

export interface PerformanceProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
  controls?: ReactNode;
}

const METRICS = ['lcp', 'inp', 'cls', 'fcp', 'ttfb'] as const;
type Percentile = 'p50' | 'p75' | 'p95';

const PERCENTILES: { value: Percentile; label: string }[] = [
  { value: 'p50', label: 'p50' },
  { value: 'p75', label: 'p75' },
  { value: 'p95', label: 'p95' },
];

const RATING_VARIANTS = {
  good: 'good',
  'needs-improvement': 'warning',
  poor: 'danger',
} as const;

const DEFAULT_LOADING_ROWS = 10;

function formatMetricValue(metric: string, value: number): string {
  if (metric === 'cls') return value.toFixed(3);
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

function getRating(metric: string, value: number): keyof typeof RATING_VARIANTS {
  const threshold = WEB_VITALS_THRESHOLDS[metric as keyof typeof WEB_VITALS_THRESHOLDS];
  if (!threshold || value <= 0) return 'good';
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

/**
 * The metric whose data is on screen. While a newly selected metric loads, the previous
 * metric's data stays visible, so labels and formatting must follow it until the new data arrives.
 */
function useShownMetric(metric: string, isPlaceholderData: boolean) {
  const [shown, setShown] = useState(metric);
  if (!isPlaceholderData && shown !== metric) setShown(metric);
  return isPlaceholderData ? shown : metric;
}

export function Performance({ websiteId, startDate, endDate, unit, controls }: PerformanceProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>('lcp');
  const [selectedPercentile, setSelectedPercentile] = useState<Percentile>('p75');
  const [chartType, handleChartTypeChange] = useChartType();
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const handleBarClick = useBarDrillDown(unit, true);

  const queryParams = { websiteId, startDate, endDate, unit };
  const stats = usePerformanceStatsQuery(queryParams);
  const chart = usePerformanceChartQuery({ ...queryParams, metric: selectedMetric });
  const data = chart.data;
  const chartMetric = useShownMetric(selectedMetric, chart.isPlaceholderData);

  const isStatsPending = stats.isLoading || stats.isFetching;
  const isChartPending = chart.isLoading || (chart.isFetching && !chart.isPlaceholderData);
  const sampleCount = stats.data?.count || 0;

  const chartData: any = useMemo(() => {
    if (!data?.chart) return { datasets: [] };

    const isLine = chartType === 'line';
    const series = [
      { key: 'p50', color: colord(CHART_COLORS[0]) },
      { key: 'p75', color: colord(CHART_COLORS[1]) },
      { key: 'p95', color: colord(CHART_COLORS[2]) },
    ] as const;

    return {
      datasets: series.map(({ key, color }) => ({
        label: key,
        data: generateTimeSeries(
          data.chart.map((d: any) => ({ x: d.t, y: Number(d[key]) })),
          startDate,
          endDate,
          unit,
          dateLocale,
        ),
        backgroundColor: color.alpha(isLine ? 0.15 : 0.65).toRgbString(),
        borderColor: color.alpha(isLine ? 0.85 : 0.75).toRgbString(),
        swatchColor: color.alpha(0.85).toRgbString(),
      })),
    };
  }, [data, startDate, endDate, unit, dateLocale, chartType]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);
  const formatTooltipValue = useCallback(
    (value: number) => formatMetricValue(chartMetric, value),
    [chartMetric],
  );
  const renderYLabel = useCallback(
    (label: string) => {
      const val = Number(label);
      if (chartMetric === 'cls') return val.toFixed(2);
      if (val >= 1000) return `${(val / 1000).toFixed(2)} s`;
      return `${Math.round(val)} ms`;
    },
    [chartMetric],
  );

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        {controls}
        <Field>
          <FieldLabel>Percentile</FieldLabel>
          <SegmentedControl<Percentile>
            value={selectedPercentile}
            onChange={setSelectedPercentile}
            items={PERCENTILES}
            aria-label="Percentile"
          />
        </Field>
        <MetricsChartPanel
          metrics={
            stats.error && !isStatsPending ? (
              <ErrorMessage />
            ) : (
              <MetricsBar aria-busy={isStatsPending}>
                {METRICS.map(metric => {
                  const value = Number(stats.data?.[metric]?.[selectedPercentile] || 0);
                  const hasValue = sampleCount > 0 && value > 0;
                  const rating = getRating(metric, value);

                  return (
                    <MetricCard
                      key={metric}
                      value={value}
                      label={t(labels[metric]) || metric.toUpperCase()}
                      formatValue={(n: number) => formatMetricValue(metric, n)}
                      muted={!isStatsPending && !hasValue}
                      loading={isStatsPending}
                      footer={
                        isStatsPending ? (
                          <Skeleton
                            style={{ width: '56px', height: '20px', borderRadius: '9999px' }}
                          />
                        ) : hasValue ? (
                          <Badge variant={RATING_VARIANTS[rating]}>
                            {t(
                              labels[rating === 'needs-improvement' ? 'needsImprovement' : rating],
                            )}
                          </Badge>
                        ) : null
                      }
                      onClick={() => setSelectedMetric(metric)}
                      selected={selectedMetric === metric}
                    />
                  );
                })}
              </MetricsBar>
            )
          }
          controls={
            <>
              <UnitFilter />
              <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
            </>
          }
          info={
            <Text size="sm" color="muted" className="tabular-nums">
              {t(labels.sampleSize)}: {formatLongNumber(sampleCount)}
            </Text>
          }
        >
          {chart.error && !isChartPending ? (
            <ErrorMessage />
          ) : (
            <BarChart
              chartData={chartData}
              chartType={chartType}
              grouped={chartType === 'bar'}
              loading={isChartPending}
              minDate={startDate}
              maxDate={endDate}
              unit={unit}
              renderXLabel={renderXLabel}
              renderYLabel={renderYLabel}
              formatValue={formatTooltipValue}
              height="400px"
              onBarClick={handleBarClick}
            />
          )}
        </MetricsChartPanel>
      </Column>
      <GridRow layout="two">
        <Column>
          <ToggleTabs
            title={t(labels.pages)}
            items={[
              {
                id: 'path',
                label: t(labels.path),
                content: (
                  <PerformanceMetricsTable
                    params={{ ...queryParams, metric: selectedMetric, type: 'path' }}
                    percentile={selectedPercentile}
                    title={t(labels.path)}
                    type="path"
                  />
                ),
              },
              {
                id: 'title',
                label: t(labels.pageTitle),
                content: (
                  <PerformanceMetricsTable
                    params={{ ...queryParams, metric: selectedMetric, type: 'title' }}
                    percentile={selectedPercentile}
                    title={t(labels.pageTitle)}
                    type="title"
                  />
                ),
              },
            ]}
          />
        </Column>
        <Column>
          <ToggleTabs
            title={t(labels.environment)}
            items={[
              {
                id: 'device',
                label: t(labels.devices),
                content: (
                  <PerformanceMetricsTable
                    params={{ ...queryParams, metric: selectedMetric, type: 'device' }}
                    percentile={selectedPercentile}
                    title={t(labels.device)}
                    type="device"
                  />
                ),
              },
              {
                id: 'browser',
                label: t(labels.browsers),
                content: (
                  <PerformanceMetricsTable
                    params={{ ...queryParams, metric: selectedMetric, type: 'browser' }}
                    percentile={selectedPercentile}
                    title={t(labels.browser)}
                    type="browser"
                  />
                ),
              },
            ]}
          />
        </Column>
      </GridRow>
    </Column>
  );
}

interface PerformanceMetricRow {
  id: string;
  label: string;
  count: number;
}

function PerformanceMetricsTable({
  params,
  percentile,
  title,
  type,
}: {
  params: Parameters<typeof usePerformanceMetricsQuery>[0];
  percentile: Percentile;
  title: string;
  type: 'path' | 'title' | 'device' | 'browser';
}) {
  const { t, labels } = useMessages();
  const { data, isLoading, isFetching, isPlaceholderData, error } =
    usePerformanceMetricsQuery(params);
  const metric = useShownMetric(params.metric, isPlaceholderData);
  const isPending = isLoading || (isFetching && !isPlaceholderData);

  const rows = useMemo<PerformanceMetricRow[]>(
    () =>
      (data ?? [])
        .filter(row => Number(row[percentile]) > 0)
        .slice(0, 20)
        .map((row, index) => ({
          id: `${row.name}-${index}`,
          label: row.name,
          count: Number(row[percentile]),
        })),
    [data, percentile],
  );

  const loadingRows = useLoadingRows(rows.length, isPending, DEFAULT_LOADING_ROWS);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <Column
      flexGrow="1"
      className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
    >
      <DataTable
        data={rows}
        loading={isPending}
        loadingRows={loadingRows}
        emptyState={<Empty />}
        aria-busy={isPending}
        className="flex-1 content-start"
      >
        <DataColumn id="label" label={title} width="minmax(0, 1fr)">
          {(row: PerformanceMetricRow) => (
            <Row alignItems="center" minWidth="0">
              <Text truncate title={row.label || undefined}>
                <MetricLabel type={type} data={row} />
              </Text>
            </Row>
          )}
        </DataColumn>
        <DataColumn
          id="count"
          label={t(labels[metric]) || metric.toUpperCase()}
          align="end"
          width="104px"
        >
          {(row: PerformanceMetricRow) => (
            <Text weight="bold" className="tabular-nums" title={String(row.count)}>
              {formatMetricValue(metric, row.count)}
            </Text>
          )}
        </DataColumn>
      </DataTable>
    </Column>
  );
}
