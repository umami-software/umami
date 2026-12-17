import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { useApi } from '../useApi';

export type SearchConsoleDimension =
  | 'query'
  | 'page'
  | 'country'
  | 'device'
  | 'date';

export type SearchConsoleType =
  | 'web'
  | 'image'
  | 'video'
  | 'news'
  | 'discover'
  | 'googleNews'
  | 'webMultimodal';

export interface SearchConsoleRow {
  key: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number | null;
}

export interface SearchConsoleData {
  dimension: SearchConsoleDimension;
  type: SearchConsoleType;
  rows: SearchConsoleRow[];
}

export interface SearchConsoleError extends Error {
  status?: number;
  code?: string;
}

function getQueryUrl(websiteId: string, cloudMode: boolean) {
  if (cloudMode) {
    const base =
      process.env.cloudUrl ||
      (typeof window !== 'undefined' ? window.location.origin : '');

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
    type = 'web',
    limit = 10,
    cloudMode = false,
  }: {
    websiteId: string;
    startDate: Date;
    endDate: Date;
    dimension: SearchConsoleDimension;
    type?: SearchConsoleType;
    limit?: number;
    cloudMode?: boolean;
  },
  options?: { enabled?: boolean },
) {
  const { get } = useApi();

  const start = format(startDate, 'yyyy-MM-dd');
  const end = format(endDate, 'yyyy-MM-dd');

  return useQuery<SearchConsoleData, SearchConsoleError>({
    queryKey: [
      'search-console',
      { websiteId, start, end, dimension, type, limit, cloudMode },
    ],
    queryFn: () =>
      get(getQueryUrl(websiteId, cloudMode), {
        websiteId,
        startDate: start,
        endDate: end,
        dimension,
        type,
        limit,
      }),
    enabled: !!websiteId && (options?.enabled ?? true),
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
}
