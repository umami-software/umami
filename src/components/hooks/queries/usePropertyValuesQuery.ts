import { EVENT_TYPE } from '@/lib/constants';
import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';
import type { PropertyLookupSource } from './usePropertyFieldsQuery';

export function usePropertyValuesQuery(
  source: PropertyLookupSource,
  websiteId: string,
  propertyName: string,
  dataType?: number,
  propertyFilters: PropertyFilter[] = [],
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    source === 'session' ? 'session-data/values' : 'event-data/values',
    {
      websiteId,
      propertyName,
      dataType,
      ...(source === 'event' && eventName && { eventName }),
      ...(source === 'pageview' && { eventType: EVENT_TYPE.pageView }),
      ...serializePropertyFilters(propertyFilters),
    },
    { ready: !!propertyName, ...options },
  );
}
