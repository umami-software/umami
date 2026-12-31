import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

export function useRevenueSessionsQuery(
  websiteId: string,
  currency: string,
  params?: Record<string, string | number>,
) {
  return usePagedAnalyticsQuery(
    'revenue/sessions',
    { currency, ...params, websiteId },
    { capped: true, modifiedKey: 'revenue-sessions', ready: !!currency },
  );
}
