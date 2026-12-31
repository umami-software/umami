import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyAggregationQuery<T = any>(
  operation:
    | 'array-series'
    | 'property-series'
    | 'date-series'
    | 'numeric-series'
    | 'numeric-stats',
  {
    source,
    websiteId,
    propertyName,
    propertyFilters,
    eventName,
    metric,
  }: {
    source: PropertyDataSource;
    websiteId: string;
    propertyName: string;
    propertyFilters: PropertyFilter[];
    eventName?: string;
    metric?: 'sum' | 'avg' | 'count';
  },
  options?: ReactQueryOptions<T>,
) {
  const isEvent = source === 'event';
  const path = isEvent ? 'event-data-pivot' : 'session-data';
  return useAnalyticsQuery<T>(
    `${path}/${operation}`,
    {
      websiteId,
      propertyName,
      metric,
      ...(isEvent && { eventName }),
      ...serializePropertyFilters(propertyFilters),
    },
    {
      dates: operation === 'date-series' || operation === 'numeric-stats' ? 'zoned' : 'series',
      ready: !!propertyName && (!isEvent || !!eventName),
      ...options,
    },
  );
}
