import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export interface RevenueStatsSeriesRow {
  x: string;
  sum: number;
  count: number;
  average: number;
  unique_count: number;
  arpu: number;
  total_sessions: number;
}

export interface RevenueStatsSeriesData {
  series: RevenueStatsSeriesRow[];
}

export function useRevenueStatsSeriesQuery(
  websiteId: string,
  currency: string,
  options?: ReactQueryOptions<RevenueStatsSeriesData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });

  return useQuery<RevenueStatsSeriesData>({
    queryKey: [
      'websites:revenue:stats:series',
      { websiteId, currency, startAt, endAt, timezone, unit, ...filters },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/revenue/stats/series`, {
        currency,
        startAt,
        endAt,
        timezone,
        unit,
        ...filters,
      }),
    enabled: !!(websiteId && currency),
    placeholderData: keepPreviousData,
    ...options,
  });
}
