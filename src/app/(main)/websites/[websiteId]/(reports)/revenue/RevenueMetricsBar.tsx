import type { ReactNode } from 'react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import type { RevenueStatsData } from '@/components/hooks/queries/useRevenueStatsQuery';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongCurrency, formatLongNumber } from '@/lib/format';

export type RevenueMetricId = 'sum' | 'average' | 'arpu' | 'count' | 'unique_count';

export interface RevenueMetricsBarProps {
  data?: RevenueStatsData;
  currency: string;
  loading?: boolean;
  error?: unknown;
  /** Highlights this metric's card. */
  selectedMetric?: RevenueMetricId;
  /** Makes the cards selectable, e.g. to choose which metric a chart shows. */
  onMetricClick?: (id: RevenueMetricId) => void;
}

interface RevenueMetricItem {
  id: RevenueMetricId;
  value: number;
  label: string;
  change: number;
  formatValue: (n: number) => string;
  tooltip?: ReactNode;
}

export function RevenueMetricsBar({
  data,
  currency,
  loading = false,
  error,
  selectedMetric,
  onMetricClick,
}: RevenueMetricsBarProps) {
  const { t, labels } = useMessages();
  const { timezone } = useTimezone();
  const { isAllTime, hasComparison } = useDateRange({ timezone });

  if (error && !loading) {
    return <ErrorMessage />;
  }

  const { sum = 0, count = 0, average = 0, unique_count = 0, arpu = 0, comparison } = data || {};

  const metrics: RevenueMetricItem[] = [
    {
      id: 'sum',
      value: sum,
      label: t(labels.total),
      change: comparison ? sum - comparison.sum : 0,
      formatValue: (n: number) => formatLongCurrency(n, currency),
    },
    {
      id: 'average',
      value: average,
      label: t(labels.aov),
      tooltip: (
        <>
          <div>Average Order Value</div>
          <div>(Total Revenue / Orders)</div>
        </>
      ),
      change: comparison ? average - comparison.average : 0,
      formatValue: (n: number) => formatLongCurrency(n, currency),
    },
    {
      id: 'arpu',
      value: arpu,
      label: t(labels.arpu),
      tooltip: (
        <>
          <div>Average Revenue Per User</div>
          <div>(Total Revenue / All Sessions)</div>
        </>
      ),
      change: comparison ? arpu - (comparison.arpu ?? 0) : 0,
      formatValue: (n: number) => formatLongCurrency(n, currency),
    },
    {
      id: 'count',
      value: count,
      label: t(labels.orders),
      change: comparison ? count - comparison.count : 0,
      formatValue: formatLongNumber,
    },
    {
      id: 'unique_count',
      value: unique_count,
      label: t(labels.uniqueCustomers),
      change: comparison ? unique_count - comparison.unique_count : 0,
      formatValue: formatLongNumber,
    },
  ];

  return (
    <MetricsBar aria-busy={loading}>
      {metrics.map(({ id, label, value, change, formatValue, tooltip }) => {
        return (
          <MetricCard
            key={id}
            value={value}
            label={label}
            tooltip={tooltip}
            change={change}
            formatValue={formatValue}
            showChange={!isAllTime && hasComparison}
            loading={loading}
            onClick={onMetricClick ? () => onMetricClick(id) : undefined}
            selected={!!onMetricClick && selectedMetric === id}
          />
        );
      })}
    </MetricsBar>
  );
}
