import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useRealtimeQuery } from '@/components/hooks';
import { RealtimeChart } from '@/components/metrics/RealtimeChart';

export function BoardRealtimeChart({ websiteId }: { websiteId: string }) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  return <RealtimeChart data={data} unit="minute" loading={isLoading} />;
}
