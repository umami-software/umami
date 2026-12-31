import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface RevenueChartData {
  chart: { x: string; t: string; y: number; count: number }[];
}

export function useRevenueChartQuery(
  websiteId: string,
  currency: string,
  options?: ReactQueryOptions<RevenueChartData>,
) {
  return useAnalyticsQuery<RevenueChartData>(
    'revenue/chart',
    { websiteId, currency },
    { placeholderData: keepPreviousData, ready: !!currency, ...options },
  );
}
