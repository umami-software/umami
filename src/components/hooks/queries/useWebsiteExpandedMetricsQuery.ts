import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export type WebsiteExpandedMetricsData = {
  name: string;
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}[];

export function useWebsiteExpandedMetricsQuery(
  websiteId: string,
  params: { type: string; limit?: number; search?: string },
  options?: ReactQueryOptions<WebsiteExpandedMetricsData>,
) {
  return useAnalyticsQuery<WebsiteExpandedMetricsData>(
    'metrics/expanded',
    { ...params, websiteId },
    {
      placeholderData: keepPreviousData,
      includePagination: true,
      dates: 'range',
      ready: !!params.type,
      ...options,
    },
  );
}
