import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface EventStatsData {
  events: number;
  visitors: number;
  visits: number;
  uniqueEvents: number;
  comparison: {
    events: number;
    visitors: number;
    visits: number;
    uniqueEvents: number;
  };
}

type EventStatsApiResponse = {
  data: EventStatsData;
};

export function useEventStatsQuery(
  { websiteId }: { websiteId: string },
  options?: ReactQueryOptions<EventStatsApiResponse, EventStatsData>,
) {
  return useAnalyticsQuery<EventStatsApiResponse, EventStatsData>(
    'events/stats',
    { websiteId },
    { dates: 'range', select: response => response.data, ...options },
  );
}
