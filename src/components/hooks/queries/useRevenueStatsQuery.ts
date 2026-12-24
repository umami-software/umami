import { keepPreviousData } from '@tanstack/react-query';
import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface RevenueStatsData {
  sum: number;
  count: number;
  average: number;
  unique_count: number;
  arpu: number;
  comparison: {
    sum: number;
    count: number;
    average: number;
    unique_count: number;
    arpu: number;
  };
}

export function useRevenueStatsQuery(
  {
    websiteId,
    currency,
    compare,
  }: {
    websiteId: string;
    currency: string;
    compare?: string;
  },
  options?: ReactQueryOptions<RevenueStatsData>,
) {
  return useAnalyticsQuery<RevenueStatsData>(
    'revenue/stats',
    { websiteId, currency, compare },
    { placeholderData: keepPreviousData, dates: 'range', ready: !!currency, ...options },
  );
}
