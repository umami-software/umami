import {
  type AnalyticsParameters,
  analyticsQueryKey,
  serializeAnalyticsQuery,
} from '@/lib/analytics-query';
import { MAX_PAGING_RESULTS } from '@/lib/constants';
import type { PageResult, ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import { useModified } from '../useModified';
import { usePageParameters } from '../usePageParameters';
import { useTimezone } from '../useTimezone';

type QueryParameters = AnalyticsParameters & Record<string, any>;

type AnalyticsOptions<T, TSelected = T> = ReactQueryOptions<T, TSelected> & {
  dates?: 'range' | 'zoned' | 'series';
  includePagination?: boolean;
  includeFilters?: boolean;
  modifiedKey?: string;
  ready?: boolean;
};

export function useAnalyticsQuery<T = any, TSelected = T>(
  path: string,
  params: QueryParameters,
  {
    dates = 'series',
    includePagination = false,
    includeFilters = true,
    modifiedKey = analyticsQueryKey(path.split('/')[0]),
    ready = true,
    ...options
  }: AnalyticsOptions<T, TSelected> = {},
) {
  const { get, useQuery } = useApi();
  const defaults = useDateParameters();
  const { toUtc } = useTimezone();
  const filters = useFilterParameters({ includePagination });
  const { modified } = useModified(modifiedKey);
  const {
    websiteId,
    startDate,
    endDate,
    startAt = defaults.startAt,
    endAt = defaults.endAt,
    // Always send the timezone, aggregates included: date property filters
    // compare calendar dates in this timezone, so omitting it made the
    // cards (range) disagree with the chart series (#5026).
    timezone = defaults.timezone,
    unit = dates === 'series' ? defaults.unit : undefined,
    ...rest
  } = params;
  const query = serializeAnalyticsQuery({
    startAt,
    endAt,
    timezone,
    unit,
    ...(includeFilters && filters),
    // An explicit undefined clears an inherited filter, e.g. search or eventType.
    ...rest,
    // Dates arrive as profile-timezone wall-clock times, as useDateRange({ timezone }) returns them.
    ...(startDate != null && { startDate: toUtc(startDate) }),
    ...(endDate != null && { endDate: toUtc(endDate) }),
  });
  return useQuery<T, Error, TSelected>({
    ...options,
    queryKey: [analyticsQueryKey(path), { websiteId, ...query, modified }],
    queryFn: () => get(`/websites/${websiteId}/${path}`, query),
    enabled: !!websiteId && ready && (options.enabled ?? true),
  });
}

export function usePagedAnalyticsQuery<T = any>(
  path: string,
  params: QueryParameters,
  {
    capped = false,
    ...options
  }: Omit<AnalyticsOptions<PageResult<T>>, 'includePagination'> & { capped?: boolean } = {},
) {
  const { pageSize, ...page } = usePageParameters();
  return useAnalyticsQuery<PageResult<T>>(
    path,
    {
      ...page,
      ...(capped && { pageSize }),
      ...params,
      ...(capped && { maxResults: MAX_PAGING_RESULTS }),
    },
    options,
  );
}
