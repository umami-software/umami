import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useApi } from '../useApi';

export type SearchConsoleDimension = 'query' | 'page' | 'country' | 'device' | 'date';

export interface SearchConsoleRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
}

export interface SearchConsoleData {
  dimension: SearchConsoleDimension;
  rows: SearchConsoleRow[];
}

export interface SearchConsoleError extends Error {
  status?: number;
  code?: string;
}

// Self-hosted Umami proxies Search Analytics requests through its authenticated API.
function getQueryUrl(websiteId: string, cloudMode: boolean) {
  if (cloudMode) {
    const base = process.env.cloudUrl || (typeof window !== 'undefined' ? window.location.origin : '');
    return `${base.replace(/\/+$/, '')}/api/integrations/google-search-console/query`;
  }

  return `/websites/${websiteId}/search-console/query`;
}

export function useSearchConsoleQuery(
  {
    websiteId,
    startDate,
    endDate,
    dimension,
    limit = 10,
    cloudMode = false,
  }: {
    websiteId: string;
    startDate: Date;
    endDate: Date;
    dimension: SearchConsoleDimension;
    limit?: number;
    cloudMode?: boolean;
  },
  options?: { enabled?: boolean },
) {
  const { get } = useApi();

  // Google reports whole days, so the range is sent as calendar dates in the viewer's timezone.
  const start = format(startDate, 'yyyy-MM-dd');
  const end = format(endDate, 'yyyy-MM-dd');

  return useQuery<SearchConsoleData, SearchConsoleError>({
    queryKey: ['search-console', { websiteId, start, end, dimension, limit, cloudMode }],
    queryFn: async () => {
      return get(getQueryUrl(websiteId, cloudMode), {
        websiteId,
        startDate: start,
        endDate: end,
        dimension,
        limit,
      });
    },
    enabled: !!websiteId && (options?.enabled ?? true),
    placeholderData: keepPreviousData,
    // Errors such as a missing connection are not transient; do not hammer Google on retry.
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}
