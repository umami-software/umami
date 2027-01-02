import { FILTER_COLUMNS, SESSION_COLUMNS } from '@/lib/constants';
import type { QueryFilters } from '@/lib/types';
import { runVisitQuery, visitRows, visitTotals } from '@/queries/sql/visits';

const FUNCTION_NAME = 'getSessionExpandedMetrics';

export interface SessionExpandedMetricsParameters {
  type: string;
  limit?: number | string;
  offset?: number | string;
}

export interface SessionExpandedMetricsData {
  name: string;
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}

export async function getSessionExpandedMetrics(
  websiteId: string,
  parameters: SessionExpandedMetricsParameters,
  filters: QueryFilters,
): Promise<SessionExpandedMetricsData[]> {
  const { type, limit = 500, offset = 0 } = parameters;
  const column = type === 'language' ? 'lower(left(language, 2))' : FILTER_COLUMNS[type] || type;
  const includeCountry = column === 'city' || column === 'region';
  return runVisitQuery(FUNCTION_NAME, db => {
    const { sql, keys, queryParams } = visitRows(db, websiteId, filters, {
      dimensions: { name: column, ...(includeCountry && { country: 'country' }) },
      joinSession: SESSION_COLUMNS.includes(type),
    });
    return {
      sql: `select ${keys}, ${visitTotals(db, filters, 'expanded')}
        from (${sql}) as visits
        where name != ''
        group by ${keys}
        order by visitors desc, visits desc, ${keys}
        limit ${limit} offset ${offset}`,
      queryParams: { ...queryParams, ...parameters },
    };
  });
}
