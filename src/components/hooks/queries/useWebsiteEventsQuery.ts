import type { ReactQueryOptions } from '@/lib/types';
import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

const EVENT_TYPES = {
  views: 1,
  events: 2,
};

export function useWebsiteEventsQuery(
  websiteId: string,
  params?: { view?: string },
  options?: ReactQueryOptions,
) {
  return usePagedAnalyticsQuery(
    'events',
    { websiteId, eventType: EVENT_TYPES[params?.view] },
    { capped: true, ...options },
  );
}
