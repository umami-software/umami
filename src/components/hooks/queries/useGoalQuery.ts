import type { Report } from '@/generated/prisma/client';
import { type AnalyticsParameters, serializeAnalyticsQuery } from '@/lib/analytics-query';
import type { ReactQueryOptions } from '@/lib/types';
import type {
  GoalBreakdownData,
  GoalChartData,
  GoalParameters,
  GoalResult,
  GoalSummaryData,
} from '@/queries/sql/goals/getGoal';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import { useModified } from '../useModified';
import { usePagedQuery } from '../usePagedQuery';
import { useAnalyticsQuery } from './useAnalyticsQuery';

/** A saved goal in the goal list, with its stats for the page's date range and filters. */
export type GoalOverviewItem = Omit<Report, 'parameters'> & {
  parameters: { type: string; value: string };
  /** Null when the goal's saved parameters can't be read. */
  stats: GoalResult | null;
};

/**
 * A page of saved goals with every goal's stats, in one request. The list's search and page come
 * from the URL, like the other definition lists; the date range and filters come from the page.
 */
export function useGoalsOverviewQuery(
  { websiteId }: { websiteId: string },
  options?: ReactQueryOptions,
) {
  const { get } = useApi();
  const { startAt, endAt, timezone, unit } = useDateParameters();
  const filters = useFilterParameters({ includePagination: false });
  const { modified } = useModified('websites:goals');
  const query = serializeAnalyticsQuery({ startAt, endAt, timezone, unit, ...filters });

  return usePagedQuery<GoalOverviewItem[]>({
    queryKey: ['websites:goals:overview', { websiteId, ...query, modified }],
    queryFn: params => get(`/websites/${websiteId}/goals/overview`, { ...query, ...params }),
    enabled: !!websiteId,
    ...options,
  });
}

export function useGoalQuery(
  params: AnalyticsParameters &
    Partial<Omit<GoalParameters, 'startDate' | 'endDate'>> & { id?: string },
  options?: ReactQueryOptions<GoalResult>,
) {
  return useAnalyticsQuery<GoalResult>(
    params.id ? `goals/${params.id}/stats` : 'goals/stats',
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
export function useGoalChartQuery(
  {
    websiteId,
    id,
    startDate,
    endDate,
    unit,
  }: { websiteId: string; id: string; startDate?: Date; endDate?: Date; unit?: string },
  options?: ReactQueryOptions<GoalChartData[]>,
) {
  return useAnalyticsQuery<GoalChartData[]>(
    `goals/${id}/chart`,
    { websiteId, startDate, endDate, unit },
    options,
  );
}

export function useGoalSummaryQuery(
  { websiteId, id }: { websiteId: string; id: string },
  options?: ReactQueryOptions<GoalSummaryData>,
) {
  return useAnalyticsQuery<GoalSummaryData>(`goals/${id}/summary`, { websiteId }, options);
}

export function useGoalBreakdownQuery(
  { websiteId, id, field }: { websiteId: string; id: string; field: string },
  options?: ReactQueryOptions<GoalBreakdownData[]>,
) {
  return useAnalyticsQuery<GoalBreakdownData[]>(
    `goals/${id}/breakdown`,
    { websiteId, field },
    options,
  );
}
