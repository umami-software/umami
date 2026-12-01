import { LoadingPanel } from '@/components/common/LoadingPanel';
import { BlockSkeleton } from '@/components/common/LoadingSkeletons';
import { useRealtimeQuery } from '@/components/hooks';
import { RealtimeChart } from '@/components/metrics/RealtimeChart';

export function BoardRealtimeChart({ websiteId }: { websiteId: string }) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      minHeight="320px"
      renderLoading={() => <BlockSkeleton height={320} />}
    >
      <RealtimeChart data={data} unit="minute" />
    </LoadingPanel>
  );
}
