import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export interface WebsitePageviewsData {
  pageviews: { x: string; y: number }[];
  sessions: { x: string; y: number }[];
}

export function useWebsitePageviewsQuery(
  { websiteId, compare }: { websiteId: string; compare?: string },
  options?: ReactQueryOptions<WebsitePageviewsData>,
) {
  return useAnalyticsQuery<WebsitePageviewsData>(
    'pageviews',
    { websiteId, compare },
    { includePagination: true, ...options },
  );
}
