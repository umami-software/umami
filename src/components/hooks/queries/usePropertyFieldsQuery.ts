import { EVENT_TYPE } from '@/lib/constants';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export type PropertyDataSource = 'event' | 'session';
export type PropertyLookupSource = PropertyDataSource | 'pageview';

export function usePropertyFieldsQuery(
  source: PropertyLookupSource,
  websiteId: string,
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    source === 'session' ? 'session-data/properties' : 'event-data/fields',
    {
      websiteId,
      ...(source === 'event' && eventName && { eventName }),
      ...(source === 'pageview' && { eventType: EVENT_TYPE.pageView }),
    },
    options,
  );
}
