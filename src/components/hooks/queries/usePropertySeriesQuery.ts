import type { EventDataSeriesPoint, PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { usePropertyAggregationQuery } from './usePropertyAggregationQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertySeriesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return usePropertyAggregationQuery<EventDataSeriesPoint[]>(
    'property-series',
    { source, websiteId, propertyName, propertyFilters, eventName },
    options,
  );
}
