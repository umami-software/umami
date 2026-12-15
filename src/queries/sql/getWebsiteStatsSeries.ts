import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import { hasEventColumnFilter } from '@/lib/params';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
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
  ...args: [websiteId: string, filters: QueryFilters]
): Promise<WebsiteStatsSeriesRow[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<WebsiteStatsSeriesRow[]> {
  const { timezone = 'utc', unit = 'day', excludeBounce } = filters;
  const { getDateSQL, getTimestampDiffSQL, parseFilters, rawQuery } = prisma;
  const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
    parseFilters({
      ...filters,
      websiteId,
    });

  return rawQuery(
    `
    select
      t.x,
      cast(coalesce(sum(t.c), 0) as bigint) as "pageviews",
      count(distinct t.session_id) as "visitors",
      count(distinct t.visit_id) as "visits",
      ${excludeBounce ? '0' : 'coalesce(sum(case when t.c = 1 and t.has_custom_event = 0 then 1 else 0 end), 0)'} as "bounces",
      cast(coalesce(sum(${getTimestampDiffSQL('t.min_time', 't.max_time')}), 0) as bigint) as "totaltime"
    from (
      select
        ${getDateSQL('website_event.created_at', unit, timezone)} as "x",
        website_event.session_id,
        website_event.visit_id,
        sum(case when website_event.event_type NOT IN (2, 5) then 1 else 0 end) as "c",
        min(website_event.created_at) as "min_time",
        max(website_event.created_at) as "max_time",
        max(case when website_event.event_type = ${EVENT_TYPE.customEvent} then 1 else 0 end) as "has_custom_event"
      from website_event
      ${cohortQuery}
      ${excludeBounceQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        and website_event.event_type != ${EVENT_TYPE.performance}
        ${filterQuery}
      group by 1, 2, 3
      having sum(case when website_event.event_type NOT IN (2, 5) then 1 else 0 end) > 0
    ) as t
    group by t.x
    order by t.x
    `,
    queryParams,
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<WebsiteStatsSeriesRow[]> {
  const { timezone = 'UTC', unit = 'day', excludeBounce } = filters;
  const { getDateSQL, parseFilters, rawQuery } = clickhouse;
  const { filterQuery, cohortQuery, excludeBounceQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
  });

  const bounceQuery = excludeBounce ? '0' : 'sumIf(1, t.c = 1 and t.has_custom_event = 0)';
  // The hourly rollup can't split an hour into minutes, and has no per-event columns to filter on.
  const useRawEvents =
    unit === 'minute' ||
    hasEventColumnFilter(filters) ||
    !!filters.eventPropertyFilters?.length ||
    !!filters.skipHourlyRollup;

  const innerQuery = useRawEvents
    ? `
      select
        ${getDateSQL('website_event.created_at', unit, timezone)} as x,
        session_id,
        visit_id,
        sumIf(1, event_type NOT IN (2, 5)) c,
        min(created_at) min_time,
        max(created_at) max_time,
        max(if(event_type = ${EVENT_TYPE.customEvent}, 1, 0)) has_custom_event
      from website_event
      ${cohortQuery}
      ${excludeBounceQuery}
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type != ${EVENT_TYPE.performance}
        ${filterQuery}
      group by x, session_id, visit_id
      having c > 0
    `
    : `
      select
        ${getDateSQL('website_event.created_at', unit, timezone)} as x,
        session_id,
        visit_id,
        sum(views) c,
        min(min_time) min_time,
        max(max_time) max_time,
        max(if(event_type = ${EVENT_TYPE.customEvent}, 1, 0)) has_custom_event
      from website_event_stats_hourly "website_event"
      ${cohortQuery}
      ${excludeBounceQuery}
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and event_type != ${EVENT_TYPE.performance}
        ${filterQuery}
      group by x, session_id, visit_id
      having c > 0
    `;

  return rawQuery(
    `
    select
      t.x as x,
      sum(t.c) as "pageviews",
      uniq(t.session_id) as "visitors",
      uniq(t.visit_id) as "visits",
      ${bounceQuery} as "bounces",
      sum(t.max_time - t.min_time) as "totaltime"
    from (${innerQuery}) as t
    group by t.x
    order by t.x
    `,
    queryParams,
    FUNCTION_NAME,
  );
}
