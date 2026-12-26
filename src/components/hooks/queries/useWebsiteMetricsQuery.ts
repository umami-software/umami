import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export type WebsiteMetricsData = {
  x: string;
  y: number;
}[];

export function useWebsiteMetricsQuery(
  websiteId: string,
  params: { type: string; limit?: number; search?: string; startAt?: number; endAt?: number },
  options?: ReactQueryOptions<WebsiteMetricsData>,
) {
  return useAnalyticsQuery<WebsiteMetricsData>(
    'metrics',
    { ...params, websiteId },
    { placeholderData: keepPreviousData, includePagination: true, dates: 'range', ...options },
  );
}
