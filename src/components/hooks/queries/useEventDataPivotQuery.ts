import { MAX_PAGING_RESULTS } from '@/lib/constants';
import { serializeEventPropertyFilters } from '@/lib/params';
import type { EventPropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useEventDataPivotQuery(
  websiteId: string,
  eventName: string,
  eventFilters: EventPropertyFilter[] = [],
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    'event-data-pivot',
    {
      websiteId,
      eventName,
      ...serializeEventPropertyFilters(eventFilters),
      maxResults: MAX_PAGING_RESULTS,
    },
    { includePagination: true, ready: !!eventName, ...options },
  );
}
