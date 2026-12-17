import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE, FILTER_COLUMNS } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import { hasEventColumnFilter } from '@/lib/params';
import prisma from '@/lib/prisma';
import type { PageResult, QueryFilters, WebsiteSession } from '@/lib/types';

const FUNCTION_NAME = 'getWebsiteSessions';
export const QUALIFIED_FILTER_COLUMNS = Object.fromEntries(
  Object.entries(FILTER_COLUMNS).map(([key, value]) => [key, `website_event.${value}`]),
);

export async function getWebsiteSessions(
  ...args: [websiteId: string, filters: QueryFilters]
): Promise<PageResult<WebsiteSession[]>> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(websiteId: string, filters: QueryFilters) {
  const { pagedRawQuery, parseFilters } = prisma;
  const { search, minDuration } = filters;
  const { filterQuery, dateQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    search: search ? `%${search}%` : undefined,
  });

  const searchQuery = search
    ? `and (distinct_id ilike {{search}}
           or city ilike {{search}}
           or browser ilike {{search}}
           or os ilike {{search}}
           or device ilike {{search}})`
    : '';

  const hasMinDuration = !!minDuration && minDuration > 0;

  // Measure duration over every event of a matched session, not just the events
  // left after filters, so unrelated filters don't shrink the measured span.
  const durationJoin = hasMinDuration
    ? `join (
      select
        website_event.session_id,
        min(website_event.created_at) as "firstAt",
        max(website_event.created_at) as "lastAt"
      from website_event
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      group by website_event.session_id
    ) session_duration on session_duration.session_id = session.session_id`
    : '';

  const havingQuery = hasMinDuration
    ? `having extract(epoch from (max(session_duration."lastAt") - min(session_duration."firstAt"))) >= {{minDuration}}`
    : '';

  return pagedRawQuery(
    `
    select
      session.session_id as "id",
      session.website_id as "websiteId",
      website_event.hostname,
      session.browser,
      session.os,
      session.device,
      session.screen,
      session.language,
      session.country,
      session.region,
      session.city,
      min(website_event.created_at) as "firstAt",
      max(website_event.created_at) as "lastAt",
      count(distinct website_event.visit_id) as "visits",
      sum(case when website_event.event_type = ${EVENT_TYPE.pageView} then 1 else 0 end) as "views",
      sum(case when website_event.event_type = ${EVENT_TYPE.customEvent} then 1 else 0 end) as "events",
      max(website_event.created_at) as "createdAt"
    from website_event 
    ${cohortQuery}
    join session on session.session_id = website_event.session_id
      and session.website_id = website_event.website_id
    ${durationJoin}
    where website_event.website_id = {{websiteId::uuid}}
      and website_event.event_type != ${EVENT_TYPE.performance}
    ${dateQuery}
    ${filterQuery}
    ${searchQuery}
    group by session.session_id, 
      session.website_id, 
      website_event.hostname, 
      session.browser, 
      session.os, 
      session.device, 
      session.screen, 
      session.language, 
      session.country, 
      session.region, 
      session.city
    ${havingQuery}
    `,
    { ...queryParams, minDuration },
    filters,
    FUNCTION_NAME,
    'max(website_event.created_at) desc, session.session_id',
  );
}

async function clickhouseQuery(websiteId: string, filters: QueryFilters) {
  const { pagedRawQuery, parseFilters, getDateStringSQL } = clickhouse;
  const { search, minDuration } = filters;
  const { filterQuery, dateQuery, cohortQuery, queryParams } = parseFilters(
    {
      ...filters,
      websiteId,
    },
    {
      columns: QUALIFIED_FILTER_COLUMNS,
    },
  );

  const hasMinDuration = !!minDuration && minDuration > 0;

  // Measure duration over every event of a matched session, not just the events
  // left after filters, so unrelated filters don't shrink the measured span.
  const havingQuery = hasMinDuration
    ? `having toInt64(toUnixTimestamp(max(session_duration.last_time)) - toUnixTimestamp(min(session_duration.first_time))) >= {minDuration:Int64}`
    : '';

  const durationJoin = () => `join (
      select
        session_id as duration_session_id,
        min(created_at) as first_time,
        max(created_at) as last_time
      from website_event
      where website_id = {websiteId:UUID}
        and event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      group by session_id
    ) session_duration on session_duration.duration_session_id = website_event.session_id`;

  const durationJoinHourly = () => `join (
      select
        session_id as duration_session_id,
        min(min_time) as first_time,
        max(max_time) as last_time
      from website_event_stats_hourly
      where website_id = {websiteId:UUID}
        and event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      group by session_id
    ) session_duration on session_duration.duration_session_id = website_event.session_id`;

  const searchQuery = search
    ? `and ((positionCaseInsensitive(website_event.distinct_id, {search:String}) > 0)
           or (positionCaseInsensitive(website_event.city, {search:String}) > 0)
           or (positionCaseInsensitive(website_event.browser, {search:String}) > 0)
           or (positionCaseInsensitive(website_event.os, {search:String}) > 0)
           or (positionCaseInsensitive(website_event.device, {search:String}) > 0))`
    : '';
  const normalizedFilterQuery = filterQuery.replace(
    /referrer_domain != hostname/g,
    'website_event.referrer_domain != website_event.hostname',
  );

  let sql = '';

  if (hasEventColumnFilter(filters) || filters.skipHourlyRollup) {
    sql = `
    select
      session_id as id,
      any(website_id) as websiteId,
      argMax(hostname, created_at) as hostname,
      argMax(browser, created_at) as browser,
      argMax(os, created_at) as os,
      argMax(device, created_at) as device,
      argMax(screen, created_at) as screen,
      argMax(language, created_at) as language,
      argMax(country, created_at) as country,
      argMax(region, created_at) as region,
      argMax(city, created_at) as city,
      ${getDateStringSQL('min(created_at)')} as firstAt,
      ${getDateStringSQL('max(created_at)')} as lastAt,
      uniq(visit_id) as visits,
      sumIf(1, event_type = ${EVENT_TYPE.pageView}) as views,
      sumIf(1, event_type = ${EVENT_TYPE.customEvent}) as events,
      max(created_at) as createdAt
    from website_event
    ${cohortQuery}
    ${hasMinDuration ? durationJoin() : ''}
    where website_id = {websiteId:UUID}
      and event_type != ${EVENT_TYPE.performance}
    ${dateQuery}
    ${normalizedFilterQuery}
    ${searchQuery}
    group by session_id
    ${havingQuery}
    order by lastAt desc, id
    `;
  } else {
    sql = `
    select
      session_id as id,
      any(website_id) as websiteId,
      argMax(arrayFirst(x -> 1, hostname), max_time) as hostname,
      argMax(browser, max_time) as browser,
      argMax(os, max_time) as os,
      argMax(device, max_time) as device,
      argMax(screen, max_time) as screen,
      argMax(language, max_time) as language,
      argMax(country, max_time) as country,
      argMax(region, max_time) as region,
      argMax(city, max_time) as city,
      ${getDateStringSQL('min(min_time)')} as firstAt,
      ${getDateStringSQL('max(max_time)')} as lastAt,
      uniq(visit_id) as visits,
      sumIf(views, event_type = ${EVENT_TYPE.pageView}) as views,
      sum(length(event_name)) as events,
      max(max_time) as createdAt
    from website_event_stats_hourly as website_event
    ${cohortQuery}
    ${hasMinDuration ? durationJoinHourly() : ''}
    where website_id = {websiteId:UUID}
      and event_type != ${EVENT_TYPE.performance}
    ${dateQuery}
    ${normalizedFilterQuery}
    ${searchQuery}
    group by session_id
    ${havingQuery}
    order by lastAt desc, id
    `;
  }

  return pagedRawQuery(sql, { ...queryParams, minDuration }, filters, FUNCTION_NAME);
}
