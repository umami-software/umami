import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useWebsiteEventsSeriesQuery(
  websiteId: string,
  params?: { limit?: number },
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    'events/series',
    { ...params, websiteId },
    { includePagination: true, ...options },
  );
}
