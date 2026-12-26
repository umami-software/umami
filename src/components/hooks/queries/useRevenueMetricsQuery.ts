import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export type RevenueMetricType = 'country' | 'region' | 'referrer' | 'channel';

export type RevenueMetricsData = {
  name: string;
  value: number;
  country?: string;
}[];

export function useRevenueMetricsQuery(
  websiteId: string,
  params: { type: RevenueMetricType; currency: string },
  options?: ReactQueryOptions<RevenueMetricsData>,
) {
  return useAnalyticsQuery<RevenueMetricsData>(
    'revenue/metrics',
    { ...params, websiteId },
    {
      placeholderData: keepPreviousData,
      dates: 'range',
      ready: !!(params.currency && params.type),
      ...options,
    },
  );
}
