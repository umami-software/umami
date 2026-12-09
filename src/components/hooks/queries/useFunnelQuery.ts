import type { Report } from '@/generated/prisma/client';
import { type AnalyticsParameters, serializeAnalyticsQuery } from '@/lib/analytics-query';
import type { ReactQueryOptions } from '@/lib/types';
import type {
  FunnelBreakdownData,
  FunnelChartData,
  FunnelParameters,
  FunnelResult,
  FunnelStep,
  FunnelTimesData,
} from '@/queries/sql/funnels/getFunnel';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import { useModified } from '../useModified';
import { usePagedQuery } from '../usePagedQuery';
import { useAnalyticsQuery } from './useAnalyticsQuery';

/** A saved funnel in the funnel list, with its stats for the page's date range and filters. */
export type FunnelOverviewItem = Omit<Report, 'parameters'> & {
  parameters: { window: number; strict?: boolean; steps: FunnelStep[] };
  /** Null when the funnel's saved parameters can't be read. */
  stats: FunnelResult[] | null;
  times: FunnelTimesData | null;
};

/**
 * A page of saved funnels with every funnel's stats and step times, in one request. The list's
 * search and page come from the URL, like the other definition lists; the date range and filters
 * come from the page.
 */
export function useFunnelsOverviewQuery(
  { websiteId }: { websiteId: string },
  options?: ReactQueryOptions,
) {
  const { get } = useApi();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const { modified } = useModified('websites:funnels');
  const query = serializeAnalyticsQuery({ startAt, endAt, timezone, unit, ...filters });

  return usePagedQuery<FunnelOverviewItem[]>({
    queryKey: ['websites:funnels:overview', { websiteId, ...query, modified }],
    queryFn: params => get(`/websites/${websiteId}/funnels/overview`, { ...query, ...params }),
    enabled: !!websiteId,
    ...options,
  });
}

export function useFunnelQuery(
  params: AnalyticsParameters &
    Partial<Omit<FunnelParameters, 'startDate' | 'endDate'>> & { id?: string },
  options?: ReactQueryOptions<FunnelResult[]>,
) {
  return useAnalyticsQuery<FunnelResult[]>(
    params.id ? `funnels/${params.id}/stats` : 'funnels/stats',
    params.id
      ? {
          websiteId: params.websiteId,
          startDate: params.startDate,
          endDate: params.endDate,
          unit: params.unit,
          timezone: params.timezone,
        }
      : params,
    options,
  );
}

/** Conversion over time. Without a range of its own, it follows the page's date range. */
export function useFunnelChartQuery(
  {
    websiteId,
    id,
    startDate,
    endDate,
    unit,
  }: { websiteId: string; id: string; startDate?: Date; endDate?: Date; unit?: string },
  options?: ReactQueryOptions<FunnelChartData[]>,
) {
  return useAnalyticsQuery<FunnelChartData[]>(
    `funnels/${id}/chart`,
    { websiteId, startDate, endDate, unit },
    options,
  );
}

export function useFunnelTimesQuery(
  { websiteId, id }: { websiteId: string; id: string },
  options?: ReactQueryOptions<FunnelTimesData>,
) {
  return useAnalyticsQuery<FunnelTimesData>(`funnels/${id}/times`, { websiteId }, options);
}

export function useFunnelBreakdownQuery(
  { websiteId, id, field }: { websiteId: string; id: string; field: string },
  options?: ReactQueryOptions<FunnelBreakdownData[]>,
) {
  return useAnalyticsQuery<FunnelBreakdownData[]>(
    `funnels/${id}/breakdown`,
    { websiteId, field },
    options,
  );
}
