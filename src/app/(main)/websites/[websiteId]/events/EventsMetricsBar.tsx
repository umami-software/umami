import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useDateRange, useMessages, useTimezone } from '@/components/hooks';
import { useEventStatsQuery } from '@/components/hooks/queries/useEventStatsQuery';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber } from '@/lib/format';

interface EventMetric {
  label: string;
  value: number;
  change: number;
  formatValue: (n: number) => string;
}

export function EventsMetricsBar({ websiteId }: { websiteId: string }) {
  const { timezone } = useTimezone();
  const { isAllTime, hasComparison } = useDateRange({ timezone });
  const { t, labels } = useMessages();
  const { data, isLoading, isFetching, error } = useEventStatsQuery({
    websiteId,
  });

  const { events, visitors, visits, uniqueEvents, comparison } = data || {};

  const metrics: EventMetric[] | null = data
    ? [
        {
          value: visitors,
          label: t(labels.visitors),
          change: visitors - comparison.visitors,
          formatValue: formatLongNumber,
        },
        {
          value: visits,
          label: t(labels.visits),
          change: visits - comparison.visits,
          formatValue: formatLongNumber,
        },
        {
          value: events,
          label: t(labels.events),
          change: events - comparison.events,
          formatValue: formatLongNumber,
        },
        {
          value: uniqueEvents,
          label: t(labels.uniqueEvents),
          change: uniqueEvents - comparison.uniqueEvents,
          formatValue: formatLongNumber,
        },
      ]
    : null;

  const isPending = isLoading || isFetching;

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  if (!isPending && !metrics) {
    return null;
  }

  // While loading, show the same cards with placeholders so the bar keeps its size.
  const cards: Partial<EventMetric>[] =
    !isPending && metrics
      ? metrics
      : [t(labels.visitors), t(labels.visits), t(labels.events), t(labels.uniqueEvents)].map(
          label => ({ label }),
        );

  return (
    <MetricsBar aria-busy={isPending}>
      {cards.map(({ label, value, change, formatValue }) => {
        return (
          <MetricCard
            key={label}
            value={value}
            label={label}
            change={change}
            formatValue={formatValue}
            showChange={!isAllTime && hasComparison}
            loading={isPending}
          />
        );
      })}
    </MetricsBar>
  );
}
