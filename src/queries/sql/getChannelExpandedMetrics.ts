import type { QueryFilters } from '@/lib/types';
import { visitChannels } from './visit-channels';
import { runVisitQuery, visitTotals } from './visits';

const FUNCTION_NAME = 'getChannelExpandedMetrics';

export interface ChannelExpandedMetricsParameters {
  limit?: number | string;
  offset?: number | string;
}

export interface ChannelExpandedMetricsData {
  name: string;
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}

export async function getChannelExpandedMetrics(
  websiteId: string,
  filters: QueryFilters = {},
): Promise<ChannelExpandedMetricsData[]> {
  return runVisitQuery(FUNCTION_NAME, db => {
    const { sql, queryParams } = visitChannels(db, websiteId, filters, 'expanded');
    return {
      sql: `select name, ${visitTotals(db, filters, 'expanded')}
        from (${sql}) as visits
        group by name order by visitors desc, visits desc`,
      queryParams,
    };
  });
}
