import type { QueryFilters } from '@/lib/types';
import { runVisitQuery, visitRows, visitTotals } from '@/queries/sql/visits';

const FUNCTION_NAME = 'getWebsiteStats';

export interface WebsiteStatsData {
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}

export async function getWebsiteStats(
  websiteId: string,
  filters: QueryFilters,
): Promise<WebsiteStatsData> {
  const rows = await runVisitQuery(FUNCTION_NAME, db => {
    const { sql, queryParams } = visitRows(db, websiteId, filters, 'total');
    return {
      sql: `select ${visitTotals(db, filters, 'website')} from (${sql}) as visits`,
      queryParams,
    };
  });
  return rows?.[0];
}
