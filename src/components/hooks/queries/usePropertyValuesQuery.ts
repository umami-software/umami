import { EVENT_TYPE } from '@/lib/constants';
import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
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
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const params = source === 'pageview' ? { ...filters, eventType: EVENT_TYPE.pageView } : filters;

  return useQuery<any>({
    queryKey: [
      `websites:${source}-data:values`,
      {
        websiteId,
        propertyName,
        dataType,
        eventName,
        propertyFilters,
        startAt,
        endAt,
        unit,
        timezone,
        ...params,
      },
    ],
    queryFn: () =>
      get(
        source !== 'session'
          ? `/websites/${websiteId}/event-data/values`
          : `/websites/${websiteId}/session-data/values`,
        {
          ...params,
          ...(source === 'event' && eventName ? { eventName } : {}),
          startAt,
          endAt,
          unit,
          timezone,
          propertyName,
          dataType,
          ...serializePropertyFilters(propertyFilters),
        },
      ),
    enabled: !!(websiteId && propertyName),
    ...options,
  });
}
