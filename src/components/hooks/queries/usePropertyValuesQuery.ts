import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyValuesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  dataType?: number,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    `${source}-data/values`,
    {
      websiteId,
      propertyName,
      dataType,
      ...(source === 'event' && eventName && { eventName }),
      ...serializePropertyFilters(propertyFilters),
    },
    { ready: !!propertyName, ...options },
  );
}
