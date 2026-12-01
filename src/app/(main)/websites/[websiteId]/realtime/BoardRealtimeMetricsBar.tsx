import { LoadingPanel } from '@/components/common/LoadingPanel';
import { MetricsBarSkeleton } from '@/components/common/LoadingSkeletons';
import { useRealtimeQuery } from '@/components/hooks';
import { RealtimeHeader } from './RealtimeHeader';

export function BoardRealtimeMetricsBar({ websiteId }: { websiteId: string }) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      minHeight="136px"
      renderLoading={() => <MetricsBarSkeleton count={4} />}
    >
      <RealtimeHeader data={data} />
    </LoadingPanel>
  );
}
