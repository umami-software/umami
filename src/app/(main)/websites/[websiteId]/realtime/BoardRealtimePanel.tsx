import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useRealtimeQuery } from '@/components/hooks';
import { RealtimeChart } from '@/components/metrics/RealtimeChart';
import { RealtimeHeader } from './RealtimeHeader';

export function BoardRealtimePanel({ websiteId, chart }: { websiteId: string; chart?: boolean }) {
  const { data, isLoading, error } = useRealtimeQuery(websiteId);

  if (error && !isLoading) {
    return <ErrorMessage />;
  }

  return chart ? (
    <RealtimeChart data={data} unit="minute" loading={isLoading} />
  ) : (
    <RealtimeHeader data={data} loading={isLoading} />
  );
}
