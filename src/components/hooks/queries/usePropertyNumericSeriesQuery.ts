import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { usePropertyAggregationQuery } from './usePropertyAggregationQuery';
import type { PropertyDataSource } from './usePropertyFieldsQuery';

export function usePropertyNumericSeriesQuery(
  source: PropertyDataSource,
  websiteId: string,
  propertyName: string,
  metric: 'sum' | 'avg' | 'count',
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return usePropertyAggregationQuery(
    'numeric-series',
    { source, websiteId, propertyName, propertyFilters, eventName, metric },
    options,
  );
}
