import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import type { RevenuParameters } from './getRevenueChart';
import type { RevenueStatsResult } from './getRevenueStats';
import { isImportedRevenue } from './importedRevenue';

const FUNCTION_NAME = 'getRevenueStatsSeries';

export interface RevenueStatsSeriesRow extends RevenueStatsResult {
  /** Bucket start, in the same format as the other time series. */
  x: string;
  total_sessions: number;
}

/**
 * The `getRevenueStats` totals, one row per `unit` bucket that has revenue. Averages are
 * recalculated from each bucket's own totals, and a customer or session active in several buckets
 * counts in each, so only `sum` and `count` add up to the totals for the whole range.
 */
export async function getRevenueStatsSeries(
  ...args: [websiteId: string, parameters: RevenuParameters, filters: QueryFilters]
): Promise<RevenueStatsSeriesRow[]> {
  const rows = await runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });

  return rows.map((row: Record<keyof RevenueStatsSeriesRow, any>) => {
    const sum = Number(row.sum);
    const count = Number(row.count);
    const total_sessions = Number(row.total_sessions);

    return {
      x: row.x,
      sum,
      count,
      average: count > 0 ? sum / count : 0,
      unique_count: Number(row.unique_count),
      arpu: total_sessions > 0 ? sum / total_sessions : 0,
      total_sessions,
    };
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
) {
  const { startDate, endDate, unit = 'day', timezone = 'utc', currency } = parameters;
  const { getDateSQL, rawQuery, parseFilters } = prisma;
  const { queryParams, filterQuery, cohortQuery, joinSessionQuery, dateQuery } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
    currency,
  });

  return rawQuery(
    `
    with
      filtered_sessions as (
        select distinct website_event.website_id, website_event.session_id
        from website_event
        ${cohortQuery}
        ${joinSessionQuery}
        where website_event.website_id = {{websiteId::uuid}}
          and website_event.event_type != ${EVENT_TYPE.performance}
        ${dateQuery}
        ${filterQuery}
      ),
      revenue_buckets as (
        select
          ${getDateSQL('revenue.created_at', unit, timezone)} as x,
          sum(revenue.revenue) as sum,
          count(case when revenue.revenue > 0 then 1 end) as count,
          count(distinct revenue.session_id) as unique_count
        from revenue
        join filtered_sessions
          on filtered_sessions.website_id = revenue.website_id
         and filtered_sessions.session_id = revenue.session_id
        where revenue.website_id = {{websiteId::uuid}}
          and revenue.created_at between {{startDate}} and {{endDate}}
          and upper(revenue.currency) = {{currency}}
        group by 1
      ),
      -- Every bucket a matching session was active in, not only the one its matching event is in:
      -- a session that lands before midnight and buys after it belongs to both days.
      session_buckets as (
        select
          ${getDateSQL('website_event.created_at', unit, timezone)} as x,
          count(distinct website_event.session_id) as total_sessions
        from website_event
        join filtered_sessions
          on filtered_sessions.website_id = website_event.website_id
         and filtered_sessions.session_id = website_event.session_id
        where website_event.website_id = {{websiteId::uuid}}
          and website_event.created_at between {{startDate}} and {{endDate}}
          and website_event.event_type != ${EVENT_TYPE.performance}
        group by 1
      )
    select
      revenue_buckets.x,
      coalesce(revenue_buckets.sum, 0) as sum,
      revenue_buckets.count,
      revenue_buckets.unique_count,
      coalesce(session_buckets.total_sessions, 0) as total_sessions
    from revenue_buckets
    left join session_buckets
      on session_buckets.x = revenue_buckets.x
    order by revenue_buckets.x
    `,
    queryParams,
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
) {
  const { startDate, endDate, unit = 'day', timezone = 'utc', currency } = parameters;
  const { getDateSQL, rawQuery, parseFilters } = clickhouse;
  const { filterQuery, cohortQuery, dateQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
    currency,
  });

  return rawQuery(
    `
    with
      filtered_sessions as (
        select
          session_id,
          countIf(not ${isImportedRevenue('event_name')}) as tracked_events
        from website_event
        ${cohortQuery}
        where website_id = {websiteId:UUID}
          and event_type != ${EVENT_TYPE.performance}
        ${dateQuery}
        ${filterQuery}
        group by session_id
      ),
      revenue_buckets as (
        select
          ${getDateSQL('website_revenue.created_at', unit, timezone)} as x,
          sum(website_revenue.revenue) as sum,
          countIf(website_revenue.revenue > 0) as count,
          uniqExact(website_revenue.session_id) as unique_count
        from website_revenue
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and upper(currency) = {currency:String}
          and (${isImportedRevenue('event_name')}
            or session_id in (select session_id from filtered_sessions))
        group by x
      ),
      -- Every bucket a matching session was active in, not only the one its matching event is in.
      -- Imported-only sessions are not visitors, so they stay out of the ARPU denominator.
      session_buckets as (
        select
          ${getDateSQL('website_event.created_at', unit, timezone)} as x,
          uniqExact(website_event.session_id) as total_sessions
        from website_event
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and event_type != ${EVENT_TYPE.performance}
          and not ${isImportedRevenue('event_name')}
          and session_id in (select session_id from filtered_sessions where tracked_events > 0)
        group by x
      )
    select
      revenue_buckets.x as x,
      revenue_buckets.sum as sum,
      revenue_buckets.count as count,
      revenue_buckets.unique_count as unique_count,
      session_buckets.total_sessions as total_sessions
    from revenue_buckets
    any left join session_buckets
      on session_buckets.x = revenue_buckets.x
    order by x
    `,
    queryParams,
    FUNCTION_NAME,
  );
}
