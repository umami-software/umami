import { usePagedAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionReplaysQuery(websiteId: string, sessionId: string, page = 1) {
  return usePagedAnalyticsQuery(
    `sessions/${sessionId}/replays`,
    { websiteId, page, search: undefined, orderBy: undefined, sortDescending: undefined },
    { includeFilters: false, ready: !!sessionId },
  );
}
