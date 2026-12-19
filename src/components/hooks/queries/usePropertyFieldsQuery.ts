import { EVENT_TYPE } from '@/lib/constants';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export type PropertyDataSource = 'event' | 'session';
export type PropertyLookupSource = PropertyDataSource | 'pageview';

export function usePropertyFieldsQuery(
  source: PropertyLookupSource,
  websiteId: string,
  eventName?: string,
  options?: ReactQueryOptions,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const params = source === 'pageview' ? { ...filters, eventType: EVENT_TYPE.pageView } : filters;

  return useQuery<any>({
    queryKey: [
      `websites:${source}-data:fields`,
      { websiteId, eventName, startAt, endAt, unit, timezone, ...params },
    ],
    queryFn: () =>
      get(
        source !== 'session'
          ? `/websites/${websiteId}/event-data/fields`
          : `/websites/${websiteId}/session-data/properties`,
        {
          ...params,
          ...(source === 'event' && eventName ? { eventName } : {}),
          startAt,
          endAt,
          unit,
          timezone,
        },
      ),
    enabled: !!websiteId,
    ...options,
  });
}
