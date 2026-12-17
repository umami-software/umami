import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { channelCase, channelPrefix } from '@/queries/sql/channel';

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
  ...args: [websiteId: string, filters?: QueryFilters]
): Promise<ChannelExpandedMetricsData[]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<ChannelExpandedMetricsData[]> {
  const { rawQuery, parseFilters, getTimestampDiffSQL } = prisma;
  const { queryParams, filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, dateQuery } =
    parseFilters({
      ...filters,
      websiteId,
    });
  const bounceQuery =
    filters.excludeBounce !== true
      ? `sum(case when visit_stats.c = 1 and visit_stats.has_custom_event = 0 then 1 else 0 end) as "bounces",`
      : '0 as "bounces",';

  return rawQuery(
    `
      WITH prefix AS (
        select ${channelPrefix('postgres', 'website_event.utm_medium')} as prefix,
            website_event.referrer_domain,
            website_event.url_query,
            website_event.utm_medium,
            website_event.utm_source,
            website_event.session_id,
            website_event.visit_id,
            website_event.hostname,
            website_event.event_id,
            website_event.event_type,
            website_event.created_at
        from website_event
        ${cohortQuery}
        ${excludeBounceQuery}
        ${joinSessionQuery}
        where website_event.website_id = {{websiteId::uuid}}
          and website_event.event_type != ${EVENT_TYPE.performance}
          ${dateQuery}
          ${filterQuery}),
  
      channels as (
        select ${channelCase('postgres')} as "name",
            session_id,
            visit_id,
            event_id,
            event_type,
            created_at
        from prefix),

      visit_channels as (
        select
          session_id,
          visit_id,
          coalesce(nullif(name, ''), 'direct') as "name"
        from (
          select
            name,
            session_id,
            visit_id,
            row_number() over (
              partition by session_id, visit_id
              order by case when name != '' then 0 else 1 end, created_at, event_id
            ) as row_num
          from channels
          where event_type != ${EVENT_TYPE.customEvent}
        ) as ranked_channels
        where row_num = 1),

      visit_stats as (
        select
          session_id,
          visit_id,
          sum(case when event_type NOT IN (2, 5) then 1 else 0 end) as c,
          min(created_at) as min_time,
          max(created_at) as max_time,
          max(case when event_type = ${EVENT_TYPE.customEvent} then 1 else 0 end) as has_custom_event
        from prefix
        group by session_id, visit_id
        having sum(case when event_type NOT IN (2, 5) then 1 else 0 end) > 0)

      select
        visit_channels.name,
        sum(visit_stats.c) as "pageviews",
        count(distinct visit_stats.session_id) as "visitors",
        count(distinct visit_stats.visit_id) as "visits",
        ${bounceQuery}
        sum(${getTimestampDiffSQL('visit_stats.min_time', 'visit_stats.max_time')}) as "totaltime"
      from visit_stats
      join visit_channels
        on visit_channels.session_id = visit_stats.session_id
        and visit_channels.visit_id = visit_stats.visit_id
      group by visit_channels.name
      order by visitors desc, visits desc
      `,
    queryParams,
    FUNCTION_NAME,
  );
}

async function clickhouseQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<ChannelExpandedMetricsData[]> {
  const { rawQuery, parseFilters } = clickhouse;
  const { queryParams, filterQuery, cohortQuery, excludeBounceQuery } = parseFilters({
    ...filters,
    websiteId,
  });
  const bounceQuery =
    filters.excludeBounce !== true
      ? `sumIf(1, t.c = 1 and t.has_custom_event = 0) as "bounces",`
      : '0 as "bounces",';

  return rawQuery(
    `
    select
      name,
      sum(t.c) as "pageviews",
      uniq(t.session_id) as "visitors",
      uniq(t.visit_id) as "visits",
      ${bounceQuery}
      sum(max_time-min_time) as "totaltime"
    from (
      select
        session_id,
        visit_id,
        coalesce(nullIf(argMinIf(name, tuple(if(name != '', 0, 1), created_at, event_id), event_type != ${EVENT_TYPE.customEvent}), ''), 'direct') as name,
        sumIf(1, event_type NOT IN (2, 5)) c,
        min(created_at) min_time,
        max(created_at) max_time,
        max(if(event_type = ${EVENT_TYPE.customEvent}, 1, 0)) has_custom_event
      from (
        select
        ${channelPrefix('clickhouse')} as prefix,
        ${channelCase('clickhouse')} AS "name",
        session_id,
        visit_id,
        event_id,
        event_type,
        created_at
        from website_event
        ${cohortQuery}
        ${excludeBounceQuery}
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and event_type != ${EVENT_TYPE.performance}
          ${filterQuery}
      )
      group by session_id, visit_id
      having c > 0
    ) as t
    group by name
    order by visitors desc, visits desc;
    `,
    queryParams,
    FUNCTION_NAME,
  );
}
