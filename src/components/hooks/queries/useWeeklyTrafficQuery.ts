import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useWeeklyTrafficQuery(websiteId: string, params?: Record<string, string | number>) {
  return useAnalyticsQuery(
    'sessions/weekly',
    { ...params, websiteId },
    { includePagination: true, dates: 'zoned', modifiedKey: 'sessions' },
  );
}
