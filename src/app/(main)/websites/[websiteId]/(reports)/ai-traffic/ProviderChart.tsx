import { useMemo } from 'react';
import type { AiTrafficReport } from '@/app/api/websites/[websiteId]/ai-traffic/schema';
import { BarChart } from '@/components/charts/BarChart';
import type { ChartType } from '@/components/charts/Chart';
import {
  useBarDrillDown,
  useDateRange,
  useLocale,
  useMessages,
  useTimezone,
} from '@/components/hooks';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { CHART_COLORS } from '@/lib/constants';
import { generateTimeSeries } from '@/lib/date';
import { formatLongNumber, formatShortTime } from '@/lib/format';

export function AiMetrics({
  summary,
  loading,
}: {
  summary?: AiTrafficReport['summary'];
  loading: boolean;
}) {
  const { t, labels } = useMessages();
  const { visits = 0, visitors = 0, bounces = 0, shareOfVisits = 0, totalTime = 0 } = summary || {};
  const percent = (n: number) => (n > 0 && n < 0.1 ? '<0.1%' : `${Math.round(n * 10) / 10}%`);
  return (
    <MetricsBar aria-busy={loading}>
      <MetricCard
        label={t('aiTraffic.visitors')}
        value={visitors}
        formatValue={formatLongNumber}
        loading={loading}
      />
      <MetricCard
        label={t('aiTraffic.visits')}
        value={visits}
        formatValue={formatLongNumber}
        loading={loading}
      />
      <MetricCard
        label={t('aiTraffic.share')}
        tooltip={t('aiTraffic.shareHelp')}
        value={shareOfVisits}
        formatValue={percent}
        loading={loading}
      />
      <MetricCard
        label={t(labels.bounceRate)}
        value={visits ? (bounces / visits) * 100 : 0}
        formatValue={n => (visits ? percent(n) : '—')}
        loading={loading}
      />
      <MetricCard
        label={t(labels.visitDuration)}
        value={visits ? totalTime / visits : 0}
        formatValue={n => (visits ? formatShortTime(Math.round(n), ['m', 's'], ' ') : '—')}
        loading={loading}
      />
    </MetricsBar>
  );
}

export function ProviderChart({
  report,
  loading,
  chartType,
}: {
  report?: AiTrafficReport;
  chartType: ChartType;
  loading: boolean;
}) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate, unit },
  } = useDateRange({ timezone });
  const { dateLocale } = useLocale();
  const onBarClick = useBarDrillDown(unit, true);
  const chartData = useMemo(() => {
    if (!report) return;
    const series = new Map<string, { x: string; y: number }[]>();
    for (const { provider, date, visits } of report.series) {
      if (!series.has(provider)) series.set(provider, []);
      series.get(provider).push({ x: date, y: visits });
    }
    return {
      datasets: report.providers.map(({ name }, index) => {
        const color = CHART_COLORS[index % CHART_COLORS.length];
        const points = series.get(name) ?? [];
        return {
          label: name,
          data: generateTimeSeries(points, startDate, endDate, unit, dateLocale).map(point => ({
            ...point,
            y: point.y ?? 0,
          })),
          backgroundColor: `${color}b3`,
          borderColor: color,
        };
      }),
    };
  }, [report, startDate, endDate, unit, dateLocale]);
  return (
    <BarChart
      minDate={startDate}
      maxDate={endDate}
      chartData={chartData}
      unit={unit}
      height="300px"
      chartType={chartType}
      stacked
      onBarClick={onBarClick}
      loading={loading}
    />
  );
}
