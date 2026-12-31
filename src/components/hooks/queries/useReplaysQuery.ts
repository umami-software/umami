import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

export function useReplaysQuery(websiteId: string, params?: Record<string, string | number>) {
  return usePagedAnalyticsQuery(
    'replays',
    { ...params, websiteId },
    { capped: true, modifiedKey: 'replays' },
  );
}
