import type { QueryFilters } from '@/lib/types';
import { visitChannels } from './visit-channels';
import { runVisitQuery } from './visits';

const FUNCTION_NAME = 'getChannelMetrics';

export interface ChannelMetricsParameters {
  limit?: number;
  offset?: number;
}

export async function getChannelMetrics(
  websiteId: string,
  filters: QueryFilters = {},
  { limit = 500, offset = 0 }: ChannelMetricsParameters = {},
) {
  const rows = await runVisitQuery(FUNCTION_NAME, db => {
    const { sql, queryParams } = visitChannels(db, websiteId, filters, 'visitors');
    const visitors = db === 'postgres' ? 'count(distinct session_id)' : 'uniq(session_id)';
    return {
      sql: `select name as x, ${visitors} as y from (${sql}) as visits
        group by name
        order by y desc, name
        limit ${limit} offset ${offset}`,
      queryParams,
    };
  });
  return rows.map(item => ({ ...item, y: Number(item.y) }));
}
