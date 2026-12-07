import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export interface WebsiteStatsSeriesRow {
  x: string;
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}

export interface WebsiteStatsSeriesData {
  series: WebsiteStatsSeriesRow[];
  startDate: string;
  endDate: string;
  compare?: {
    series: WebsiteStatsSeriesRow[];
    startDate: string;
    endDate: string;
  };
}

export function useWebsiteStatsSeriesQuery(
  { websiteId, compare }: { websiteId: string; compare?: string },
  options?: ReactQueryOptions<WebsiteStatsSeriesData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const filters = useFilterParameters();

  return useQuery<WebsiteStatsSeriesData>({
    queryKey: [
      'websites:stats:series',
      { websiteId, compare, startAt, endAt, unit, timezone, ...filters },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/stats/series`, {
        compare,
        startAt,
        endAt,
        unit,
        timezone,
        ...filters,
      }),
    enabled: !!websiteId,
    ...options,
  });
}
