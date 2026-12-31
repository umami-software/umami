import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionDataValuesQuery(
  websiteId: string,
  propertyName: string,
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    'session-data/values',
    { websiteId, propertyName },
    { includePagination: true, ready: !!propertyName, ...options },
  );
}
