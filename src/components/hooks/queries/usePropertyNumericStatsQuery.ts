import type { EventDataNumericStats, PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { usePropertyAggregationQuery } from './usePropertyAggregationQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyNumericStatsQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return usePropertyAggregationQuery<EventDataNumericStats>(
    'numeric-stats',
    { source, websiteId, propertyName, propertyFilters, eventName },
    options,
  );
}
