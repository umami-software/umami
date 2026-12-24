import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionDataActivityStatsQuery(
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    'session-data/stats',
    { websiteId, propertyName, ...serializePropertyFilters(propertyFilters) },
    { ready: !!propertyName, ...options },
  );
}
