import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useRealtimeQuery } from '@/components/hooks';
import { RealtimeHeader } from './RealtimeHeader';

export function BoardRealtimeMetricsBar({ websiteId }: { websiteId: string }) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  return <RealtimeHeader data={data} loading={isLoading} />;
}
