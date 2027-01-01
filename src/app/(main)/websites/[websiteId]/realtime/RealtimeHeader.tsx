import { useMessages } from '@/components/hooks';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { formatLongNumber } from '@/lib/format';
import type { RealtimeData } from '@/lib/types';

export function RealtimeHeader({
  data,
  loading = false,
}: {
  data?: RealtimeData;
  loading?: boolean;
}) {
  const { t, labels } = useMessages();
  const { views = 0, visitors = 0, events = 0, countries = 0 } = data?.totals || {};

  return (
    <MetricsBar aria-busy={loading}>
      <MetricCard
        label={t(labels.views)}
        value={views}
        formatValue={formatLongNumber}
        loading={loading}
      />
      <MetricCard
        label={t(labels.visitors)}
        value={visitors}
        formatValue={formatLongNumber}
        loading={loading}
      />
      <MetricCard
        label={t(labels.events)}
        value={events}
        formatValue={formatLongNumber}
        loading={loading}
      />
      <MetricCard
        label={t(labels.countries)}
        value={countries}
        formatValue={formatLongNumber}
        loading={loading}
      />
    </MetricsBar>
  );
}
