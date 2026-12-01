'use client';
import {
  Column,
  Field,
  FieldLabel,
  Grid,
  Heading,
  Row,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Text,
} from '@umami/react-zen';
import { colord } from 'colord';
import { useCallback, useMemo, useState } from 'react';
import { BarChart } from '@/components/charts/BarChart';
import { Badge } from '@/components/common/Badge';
import { GridRow } from '@/components/common/GridRow';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import {
  BlockSkeleton,
  MetricsBarSkeleton,
  TextSkeleton,
} from '@/components/common/LoadingSkeletons';
import { Panel } from '@/components/common/Panel';
import {
  useBarDrillDown,
  useLocale,
  useMessages,
  usePerformanceChartQuery,
  usePerformanceMetricsQuery,
  usePerformanceStatsQuery,
} from '@/components/hooks';
import { ListTable } from '@/components/metrics/ListTable';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { renderDateLabels } from '@/lib/charts';
import { CHART_COLORS, WEB_VITALS_THRESHOLDS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import styles from './Performance.module.css';

export interface PerformanceProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  unit: string;
}

const METRICS = ['lcp', 'inp', 'cls', 'fcp', 'ttfb'] as const;

const METRIC_LABELS: Record<string, string> = {
  lcp: 'Largest Contentful Paint',
  inp: 'Interaction to Next Paint',
  cls: 'Cumulative Layout Shift',
  fcp: 'First Contentful Paint',
  ttfb: 'Time to First Byte',
};

function formatMetricValue(metric: string, value: number): string {
  if (metric === 'cls') return value.toFixed(3);
  if (value >= 1000) return `${(value / 1000).toFixed(2)} s`;
  return `${Math.round(value)} ms`;
}

const RATING_VARIANTS = {
  good: 'good',
  'needs-improvement': 'warning',
  poor: 'danger',
} as const;

function getRating(metric: string, value: number): keyof typeof RATING_VARIANTS {
  const threshold = WEB_VITALS_THRESHOLDS[metric as keyof typeof WEB_VITALS_THRESHOLDS];
  if (!threshold || value <= 0) return 'good';
  if (value <= threshold.good) return 'good';
  if (value <= threshold.poor) return 'needs-improvement';
  return 'poor';
}

function formatListCount(metric: string, value: number): string {
  return metric === 'cls' ? value.toFixed(3) : `${(value / 1000).toFixed(2)} s`;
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

const PERCENTILES = [
  { id: 'p50', label: 'p50 — Median' },
  { id: 'p75', label: 'p75 — 75th Percentile' },
  { id: 'p95', label: 'p95 — 95th Percentile' },
] as const;

const percentileItems = PERCENTILES.map(({ id, label }) => ({ value: id, label }));

export function Performance({ websiteId, startDate, endDate, unit }: PerformanceProps) {
  const [selectedMetric, setSelectedMetric] = useState<string>('lcp');
  const [selectedPercentile, setSelectedPercentile] = useState<'p50' | 'p75' | 'p95'>('p75');
  const { t, labels } = useMessages();
  const { locale, dateLocale } = useLocale();
  const handleBarClick = useBarDrillDown(unit, true);

  const queryParams = { websiteId, startDate, endDate, unit };
  const stats = usePerformanceStatsQuery(queryParams);
  const chart = usePerformanceChartQuery({ ...queryParams, metric: selectedMetric });
  const data = chart.data;
  const chartMetric = useShownMetric(selectedMetric, chart.isPlaceholderData);

  const chartData: any = useMemo(() => {
    if (!data?.chart) return { datasets: [] };

    const p50Color = colord(CHART_COLORS[0]);
    const p75Color = colord(CHART_COLORS[1]);
    const p95Color = colord(CHART_COLORS[2]);

    return {
      datasets: [
        {
          label: 'p50',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p50) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p50Color.alpha(0.8).toRgbString(),
          backgroundColor: p50Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
        {
          label: 'p75',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p75) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p75Color.alpha(0.8).toRgbString(),
          backgroundColor: p75Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
        {
          label: 'p95',
          data: generateTimeSeries(
            data.chart.map((d: any) => ({ x: d.t, y: Number(d.p95) })),
            startDate,
            endDate,
            unit,
            dateLocale,
          ),
          type: 'line',
          borderColor: p95Color.alpha(0.8).toRgbString(),
          backgroundColor: p95Color.alpha(0.1).toRgbString(),
          borderWidth: 2,
          fill: false,
          tension: 0.3,
          pointRadius: 2,
        },
      ],
    };
  }, [data, startDate, endDate, unit]);

  const renderXLabel = useCallback(renderDateLabels(unit, locale), [unit, locale]);

  return (
    <Column gap>
      <Grid columns="280px" gap>
        <Field>
          <FieldLabel>Percentile</FieldLabel>
          <Select
            items={percentileItems}
            value={selectedPercentile}
            onValueChange={value => setSelectedPercentile(value as 'p50' | 'p75' | 'p95')}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {PERCENTILES.map(({ id, label }) => (
                  <SelectItem key={id} value={id}>
                    {label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </Field>
      </Grid>
      <Column gap>
        <LoadingPanel
          data={stats.data}
          isLoading={stats.isLoading}
          error={stats.error}
          renderLoading={() => <MetricsBarSkeleton count={METRICS.length} showChange />}
        >
          <MetricsBar>
            {METRICS.map(metric => {
              const value = Number(stats.data?.[metric]?.[selectedPercentile] || 0);
              const rating = getRating(metric, value);

              return (
                <MetricCard
                  key={metric}
                  value={value}
                  label={t(labels[metric]) || metric.toUpperCase()}
                  formatValue={(n: number) => formatMetricValue(metric, n)}
                  footer={
                    <Badge variant={RATING_VARIANTS[rating]}>
                      {t(labels[rating === 'needs-improvement' ? 'needsImprovement' : rating])}
                    </Badge>
                  }
                  onClick={() => setSelectedMetric(metric)}
                  selected={selectedMetric === metric}
                />
              );
            })}
          </MetricsBar>
        </LoadingPanel>
        <LoadingPanel
          data={chart.data}
          isLoading={chart.isLoading}
          error={chart.error}
          renderLoading={() => (
            <Panel>
              <Column gap="4" padding="4">
                <TextSkeleton title lines={0} />
                <BlockSkeleton height={400} />
              </Column>
            </Panel>
          )}
        >
          <Panel>
            <Column gap="4" padding="4">
              <Row justifyContent="space-between" alignItems="center">
                <Text weight="bold">{METRIC_LABELS[chartMetric]}</Text>
                <Row gap="4">
                  <Text size="sm" className={styles.sampleCount}>
                    {t(labels.sampleSize)}: {formatLongNumber(stats.data?.count || 0)}
                  </Text>
                </Row>
              </Row>
              <BarChart
                chartData={chartData}
                minDate={startDate}
                maxDate={endDate}
                unit={unit}
                renderXLabel={renderXLabel}
                renderYLabel={(label: string) => {
                  const val = Number(label);
                  if (chartMetric === 'cls') return val.toFixed(2);
                  if (val >= 1000) return `${(val / 1000).toFixed(2)} s`;
                  return `${Math.round(val)} ms`;
                }}
                height="400px"
                onBarClick={handleBarClick}
              />
            </Column>
          </Panel>
        </LoadingPanel>
        <GridRow layout="two">
          <Panel>
            <Tabs>
              <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
                <Heading size="2xl">{t(labels.pages)}</Heading>
                <TabsList>
                  <TabsTrigger className="text-xs" value="path">
                    {t(labels.path)}
                  </TabsTrigger>
                  <TabsTrigger className="text-xs" value="title">
                    {t(labels.pageTitle)}
                  </TabsTrigger>
                </TabsList>
              </Row>
              <TabsContent value="path">
                <PerformanceMetricsTable
                  params={{ ...queryParams, metric: selectedMetric, type: 'path' }}
                  percentile={selectedPercentile}
                  renderLabel={({ label }: { label: string }) => <Text>{label}</Text>}
                />
              </TabsContent>
              <TabsContent value="title">
                <PerformanceMetricsTable
                  params={{ ...queryParams, metric: selectedMetric, type: 'title' }}
                  percentile={selectedPercentile}
                  renderLabel={(row: any) => <MetricLabel type="title" data={row} />}
                />
              </TabsContent>
            </Tabs>
          </Panel>
          <Panel>
            <Tabs>
              <Row alignItems="center" justifyContent="space-between" gap="3" wrap="wrap">
                <Heading size="2xl">{t(labels.environment)}</Heading>
                <TabsList>
                  <TabsTrigger className="text-xs" value="device">
                    {t(labels.device)}
                  </TabsTrigger>
                  <TabsTrigger className="text-xs" value="browser">
                    {t(labels.browser)}
                  </TabsTrigger>
                </TabsList>
              </Row>
              <TabsContent value="device">
                <PerformanceMetricsTable
                  params={{ ...queryParams, metric: selectedMetric, type: 'device' }}
                  percentile={selectedPercentile}
                  renderLabel={(row: any) => <MetricLabel type="device" data={row} />}
                />
              </TabsContent>
              <TabsContent value="browser">
                <PerformanceMetricsTable
                  params={{ ...queryParams, metric: selectedMetric, type: 'browser' }}
                  percentile={selectedPercentile}
                  renderLabel={(row: any) => <MetricLabel type="browser" data={row} />}
                />
              </TabsContent>
            </Tabs>
          </Panel>
        </GridRow>
      </Column>
    </Column>
  );
}

function PerformanceMetricsTable({
  params,
  percentile,
  renderLabel,
}: {
  params: Parameters<typeof usePerformanceMetricsQuery>[0];
  percentile: 'p50' | 'p75' | 'p95';
  renderLabel: (row: any) => React.ReactNode;
}) {
  const { t, labels } = useMessages();
  const { data, isLoading, isPlaceholderData, error } = usePerformanceMetricsQuery(params);
  const metric = useShownMetric(params.metric, isPlaceholderData);
  return (
    <LoadingPanel data={data} isLoading={isLoading} error={error}>
      <ListTable
        metric={t(labels[metric]) || metric.toUpperCase()}
        showPercentage={false}
        formatCount={(n: number) => formatListCount(metric, n)}
        data={(data ?? [])
          .filter(row => Number(row[percentile]) > 0)
          .slice(0, 20)
          .map(row => ({ label: row.name, count: Number(row[percentile]), percent: 0 }))}
        renderLabel={renderLabel}
      />
    </LoadingPanel>
  );
}
