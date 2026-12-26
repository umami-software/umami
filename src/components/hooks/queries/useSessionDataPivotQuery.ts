import { MAX_PAGING_RESULTS } from '@/lib/constants';
import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionDataPivotQuery(
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    'session-data-pivot',
    {
      websiteId,
      propertyName,
      ...serializePropertyFilters(propertyFilters),
      maxResults: MAX_PAGING_RESULTS,
    },
    { includePagination: true, ready: !!propertyName, ...options },
  );
}
