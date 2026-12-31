import type { QueryFilters } from '@/lib/types';
import { runVisitQuery, visitRows, visitTotals } from '@/queries/sql/visits';
import type { WebsiteStatsData } from './getWebsiteStats';

const FUNCTION_NAME = 'getWebsiteStatsSeries';

export interface WebsiteStatsSeriesRow extends WebsiteStatsData {
  /** Bucket start, in the same format as the other time series. */
  x: string;
}

/**
 * The `getWebsiteStats` totals, one row per `unit` bucket. A visit that crosses a bucket boundary
 * counts in each bucket it has events in, as visitors already do in `getSessionStats`.
 */
export async function getWebsiteStatsSeries(
  websiteId: string,
  filters: QueryFilters,
): Promise<WebsiteStatsSeriesRow[]> {
  return runVisitQuery(FUNCTION_NAME, db => {
    const { sql, queryParams } = visitRows(db, websiteId, filters, 'series');
    return {
      sql: `select x, ${visitTotals(db, filters, 'website')} from (${sql}) as visits group by x order by x`,
      queryParams,
    };
  });
}
