import { useDateRange, useGoalQuery, useTimezone } from '@/components/hooks';

/** A saved goal's conversion for the page's date range. The list and the detail share its cache. */
export function useGoalStats(websiteId: string, id: string) {
  const { timezone } = useTimezone();
  const {
    dateRange: { startDate, endDate },
  } = useDateRange({ timezone });

  return useGoalQuery({ websiteId, id, startDate, endDate });
}
