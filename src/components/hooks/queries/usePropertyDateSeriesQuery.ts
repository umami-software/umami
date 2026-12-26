import type { EventDataDateSeriesPoint, PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { usePropertyAggregationQuery } from './usePropertyAggregationQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyDateSeriesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return usePropertyAggregationQuery<EventDataDateSeriesPoint[]>(
    'date-series',
    { source, websiteId, propertyName, propertyFilters, eventName },
    options,
  );
}
