import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

export function useWebsiteSessionsQuery(
  websiteId: string,
  params?: Record<string, string | number>,
) {
  return usePagedAnalyticsQuery(
    'sessions',
    { ...params, websiteId },
    { capped: true, modifiedKey: 'sessions' },
  );
}
