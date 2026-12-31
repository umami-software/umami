import type { Report } from '@/generated/prisma/client';
import type { AnalyticsParameters } from '@/lib/analytics-query';
import type { ReactQueryOptions } from '@/lib/types';
import type {
  GoalBreakdownData,
  GoalChartData,
  GoalParameters,
  GoalResult,
  GoalSummaryData,
} from '@/queries/sql/goals/getGoal';
import { useAnalyticsQuery, usePagedAnalyticsQuery } from './useAnalyticsQuery';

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
  return usePagedAnalyticsQuery<GoalOverviewItem[]>('goals/overview', { websiteId }, options);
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
