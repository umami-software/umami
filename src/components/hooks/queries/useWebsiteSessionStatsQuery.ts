import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useWebsiteSessionStatsQuery(websiteId: string, options?: ReactQueryOptions) {
  return useAnalyticsQuery(
    'sessions/stats',
    { websiteId },
    { includePagination: true, ...options },
  );
}
