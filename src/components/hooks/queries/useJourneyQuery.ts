import type { AnalyticsParameters } from '@/lib/analytics-query';
import type { ReactQueryOptions } from '@/lib/types';
import type { JourneyParameters, JourneyResult } from '@/queries/sql/journeys/getJourney';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useJourneyQuery(
  {
    eventType,
    ...params
  }: AnalyticsParameters &
    Partial<Omit<JourneyParameters, 'startDate' | 'endDate'>> & { eventType?: number },
  options?: ReactQueryOptions<JourneyResult[]>,
) {
  // Without a selected event type, journeys inherit the page filter.
  return useAnalyticsQuery<JourneyResult[]>(
    'journeys',
    eventType === undefined ? params : { ...params, eventType },
    options,
  );
}
