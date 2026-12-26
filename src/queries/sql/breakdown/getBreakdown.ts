import { FILTER_COLUMNS, SESSION_COLUMNS } from '@/lib/constants';
import type { QueryFilters } from '@/lib/types';
import { runVisitQuery, visitRows, visitTotals } from '@/queries/sql/visits';

export interface BreakdownParameters {
  startDate: Date;
  endDate: Date;
  fields: string[];
}

export interface BreakdownData {
  views: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
  [field: string]: string | number;
}

export async function getBreakdown(
  websiteId: string,
  parameters: BreakdownParameters,
  filters: QueryFilters,
): Promise<BreakdownData[]> {
  const { startDate, endDate, fields } = parameters;
  return runVisitQuery(undefined, db => {
    const { sql, keys, queryParams } = visitRows(
      db,
      websiteId,
      { ...filters, startDate, endDate },
      {
        dimensions: Object.fromEntries(
          fields.map(name => [
            name,
            name === 'entry' ? 'entry_page.entry_url_path' : FILTER_COLUMNS[name],
          ]),
        ),
        joinSession: fields.some(name => SESSION_COLUMNS.includes(name)),
        joinEntry: fields.includes('entry'),
      },
    );
    return {
      sql: `select ${visitTotals(db, filters, 'breakdown')}, ${keys}
        from (${sql}) as visits
        group by ${keys}
        order by visitors desc, views desc
        limit 500`,
      queryParams,
    };
  });
}
