import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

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
  return useAnalyticsQuery<WebsiteStatsSeriesData>(
    'stats/series',
    { websiteId, compare },
    { includePagination: true, ...options },
  );
}
