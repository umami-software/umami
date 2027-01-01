import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export type PropertyDataSource = 'event' | 'session';

export function usePropertyFieldsQuery(
  source: PropertyDataSource,
  websiteId: string,
  eventName?: string,
  options?: ReactQueryOptions,
) {
  return useAnalyticsQuery(
    source === 'event' ? 'event-data/fields' : 'session-data/properties',
    { websiteId, ...(source === 'event' && eventName && { eventName }) },
    options,
  );
}
