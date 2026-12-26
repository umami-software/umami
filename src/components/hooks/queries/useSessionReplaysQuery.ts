import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionReplaysQuery(websiteId: string, sessionId: string) {
  return usePagedAnalyticsQuery(
    `sessions/${sessionId}/replays`,
    { websiteId },
    { includeFilters: false, ready: !!sessionId },
  );
}
