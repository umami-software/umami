import clickhouse from '@/lib/clickhouse';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';

const FUNCTION_NAME = 'getEventStats';

export interface EventStatsParameters {
  limit?: number | string;
}

interface WebsiteEventMetric {
  x: string;
  t: string;
  y: number;
}

export async function getEventStats(
  ...args: [websiteId: string, parameters: EventStatsParameters, filters: QueryFilters]
): Promise<WebsiteEventMetric[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

function parseLimit(limit?: number | string): number | undefined {
  const parsed = Number(limit);

  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

// Keep all time buckets for the top N event names within the already-filtered series,
// avoiding an unfiltered second scan and running after arrayJoin on ClickHouse rollups.
function withEventLimit(seriesQuery: string, limit?: number | string): string {
  const maxEvents = parseLimit(limit);

  if (!maxEvents) {
    return `${seriesQuery}\n    order by t`;
  }

  return `
    select x, t, y
    from (
      select x, t, y, dense_rank() over (order by total desc, x) as rnk
      from (
        select x, t, y, sum(y) over (partition by x) as total
        from (
          ${seriesQuery}
        ) as grouped
      ) as totals
    ) as ranked
    where rnk <= ${maxEvents}
    order by t
  `;
}

async function relationalQuery(
  websiteId: string,
  parameters: EventStatsParameters,
  filters: QueryFilters,
) {
  const { limit } = parameters;
  const { timezone = 'utc', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, parseFilters } = prisma;
  const { filterQuery, cohortQuery, joinSessionQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });

  const seriesQuery = `
    select
      website_event.event_name x,
      ${getDateSQL('website_event.created_at', unit, timezone)} t,
      count(*) y
    from website_event
    ${cohortQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type = 2
      ${filterQuery}
    group by 1, 2`;

  return rawQuery(withEventLimit(seriesQuery, limit), queryParams, FUNCTION_NAME);
}

async function clickhouseQuery(
  websiteId: string,
  parameters: EventStatsParameters,
  filters: QueryFilters,
): Promise<{ x: string; t: string; y: number }[]> {
  const { limit } = parameters;
  const { timezone = 'UTC', unit = 'day' } = filters;
  const { rawQuery, getDateSQL, parseFilters } = clickhouse;
  const { useRawEvents, filterQuery, cohortQuery, queryParams } = parseFilters(
    { ...filters, websiteId },
    { bucketUnit: unit, rollup: 'unfiltered' },
  );

  const seriesQuery = useRawEvents
    ? `
    select
      event_name x,
      ${getDateSQL('created_at', unit, timezone)} t,
      count(*) y
    from website_event
    ${cohortQuery}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type = 2
      ${filterQuery}
    group by x, t`
    : `
    select
      event_name x,
      ${getDateSQL('created_at', unit, timezone)} t,
      count(*) y
    from (
      select arrayJoin(event_name) as event_name,
        created_at
      from website_event_stats_hourly website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type = 2
    ) as g
    group by x, t`;

  return rawQuery(withEventLimit(seriesQuery, limit), queryParams, FUNCTION_NAME);
}
