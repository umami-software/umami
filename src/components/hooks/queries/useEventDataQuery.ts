import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useEventDataQuery(websiteId: string, eventId: string, options?: ReactQueryOptions) {
  return useAnalyticsQuery(
    `event-data/${eventId}`,
    { websiteId },
    { includePagination: true, ready: !!eventId, ...options },
  );
}
