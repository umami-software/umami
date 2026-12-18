import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { channelCase, channelPrefix } from '@/queries/sql/channel';
import type { RevenuParameters } from './getRevenueChart';
import { isImportedRevenue } from './importedRevenue';

export interface RevenueMetricsResult {
  country: { name: string; value: number }[];
  region: { name: string; value: number; country: string }[];
  referrer: { name: string; value: number }[];
  channel: { name: string; value: number }[];
}

export type RevenueMetricType = keyof RevenueMetricsResult;

export async function getRevenueMetrics(
  ...args: [
    websiteId: string,
    parameters: RevenuParameters,
    filters: QueryFilters,
    type: RevenueMetricType,
  ]
): Promise<RevenueMetricsResult[RevenueMetricType]> {
  return runQuery({
    [PRISMA]: () => relationalQuery(...args),
    [CLICKHOUSE]: () => clickhouseQuery(...args),
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
  type: RevenueMetricType,
): Promise<RevenueMetricsResult[RevenueMetricType]> {
  const { startDate, endDate, currency } = parameters;
  const { rawQuery, parseFilters } = prisma;
  const { queryParams, filterQuery, cohortQuery, joinSessionQuery, dateQuery } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
    currency,
  });
  const filteredSessionsQuery = `
    filtered_sessions as (
      select distinct website_event.website_id, website_event.session_id
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      ${filterQuery}
    )
  `;
  const filteredRevenueQuery = `
    filtered_revenue as (
      select revenue.website_id, revenue.session_id, revenue.created_at, revenue.revenue
      from revenue
      join filtered_sessions
        on filtered_sessions.website_id = revenue.website_id
       and filtered_sessions.session_id = revenue.session_id
      where revenue.website_id = {{websiteId::uuid}}
        and revenue.created_at between {{startDate}} and {{endDate}}
        and upper(revenue.currency) = {{currency}}
    )
  `;

  if (type === 'country') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${filteredRevenueQuery}
      select
        session.country as "name",
        sum(filtered_revenue.revenue) as "value"
      from filtered_revenue
      join session
        on session.website_id = filtered_revenue.website_id
          and session.session_id = filtered_revenue.session_id
      group by session.country
      order by value desc
      `,
      queryParams,
    );
  }

  if (type === 'region') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${filteredRevenueQuery}
      select
        session.country,
        session.region as "name",
        sum(filtered_revenue.revenue) as "value"
      from filtered_revenue
      join session
        on session.website_id = filtered_revenue.website_id
          and session.session_id = filtered_revenue.session_id
      group by session.country, session.region
      order by value desc
      `,
      queryParams,
    );
  }

  // Revenue is credited to the session's first event in the range, preferring an event that
  // matches the traffic-source filters so a filtered breakdown agrees with the filter.
  const attributedQuery = `
    session_revenue as (
      select revenue.session_id, sum(revenue.revenue) as value
      from revenue
      join filtered_sessions
        on filtered_sessions.website_id = revenue.website_id
       and filtered_sessions.session_id = revenue.session_id
      where revenue.website_id = {{websiteId::uuid}}
        and revenue.created_at between {{startDate}} and {{endDate}}
        and upper(revenue.currency) = {{currency}}
      group by revenue.session_id
    ),
    first_event as (
      select distinct on (session_id)
        session_id, referrer_domain, url_query, utm_medium, utm_source, hostname
      from website_event
      where website_id = {{websiteId::uuid}}
        and created_at between {{startDate}} and {{endDate}}
        and session_id in (select session_id from session_revenue)
      order by session_id, case when ${getAttributionMatch(filters, parseFilters)} then 0 else 1 end, created_at
    ),
    attributed as (
      select
        session_revenue.value,
        first_event.referrer_domain,
        first_event.url_query,
        first_event.utm_medium,
        first_event.utm_source,
        first_event.hostname
      from session_revenue
      join first_event
        on first_event.session_id = session_revenue.session_id
    )
  `;

  if (type === 'referrer') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${attributedQuery}
      select
        referrer_domain as "name",
        sum(value) as "value"
      from attributed
      group by referrer_domain
      order by value desc
      `,
      queryParams,
    );
  }

  return rawQuery(
    `
    with
    ${filteredSessionsQuery},
    ${attributedQuery},
    revenue_prefix as (
      select
        ${channelPrefix('postgres')} as prefix,
        coalesce(referrer_domain, '') as referrer_domain,
        coalesce(url_query, '') as url_query,
        utm_medium,
        utm_source,
        hostname,
        value
      from attributed),

    channels AS (
      select
        ${channelCase('postgres', true)} AS "name",
        value
      from revenue_prefix)

    select name, sum(value) as value
    from channels
    group by name
    order by value desc
    `,
    queryParams,
  );
}

async function clickhouseQuery(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
  type: RevenueMetricType,
): Promise<RevenueMetricsResult[RevenueMetricType]> {
  const { startDate, endDate, currency } = parameters;
  const { rawQuery, parseFilters } = clickhouse;
  const { filterQuery, cohortQuery, dateQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
    currency,
  });

  // Imported revenue is always kept, whether or not its session matches the filters.
  const filteredRevenueQuery = `
    filtered_sessions as (
      select session_id
      from website_event
      ${cohortQuery}
      where website_id = {websiteId:UUID}
        and event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      ${filterQuery}
      group by session_id
    ),
    filtered_revenue as (
      select session_id, revenue
      from website_revenue
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and upper(currency) = {currency:String}
        and (${isImportedRevenue('event_name')}
          or session_id in (select session_id from filtered_sessions))
    )
  `;

  if (type === 'country' || type === 'region') {
    // Left join: revenue whose session has no event row still counts, under an empty location.
    const revenueSessionQuery = `
      revenue_session as (
        select session_id, any(country) as country, any(region) as region
        from website_event
        where website_id = {websiteId:UUID}
          and created_at between {startDate:DateTime64} and {endDate:DateTime64}
          and session_id in (select session_id from filtered_revenue)
        group by session_id
      )
    `;

    if (type === 'country') {
      return rawQuery<{ name: string; value: number }[]>(
        `
        with
        ${filteredRevenueQuery},
        ${revenueSessionQuery}
        select
          revenue_session.country as "name",
          sum(filtered_revenue.revenue) as "value"
        from filtered_revenue
        any left join revenue_session
          on revenue_session.session_id = filtered_revenue.session_id
        group by revenue_session.country
        order by value desc
        `,
        queryParams,
      );
    }

    return rawQuery<{ name: string; value: number; country: string }[]>(
      `
      with
      ${filteredRevenueQuery},
      ${revenueSessionQuery}
      select
        revenue_session.country as country,
        revenue_session.region as "name",
        sum(filtered_revenue.revenue) as "value"
      from filtered_revenue
      any left join revenue_session
        on revenue_session.session_id = filtered_revenue.session_id
      group by revenue_session.country, revenue_session.region
      order by value desc
      `,
      queryParams,
    );
  }

  // Revenue is credited to the session's first tracked event in the range, preferring an event
  // that matches the traffic-source filters so a filtered breakdown agrees with the filter.
  // Imported events are not visits, so a session with nothing else (tracked = 0) has no
  // referrer or channel.
  const attributedQuery = `
    session_revenue as (
      select session_id, sum(revenue) as value
      from filtered_revenue
      group by session_id
    ),
    first_event as (
      select
        session_id,
        argMin(
          tuple(referrer_domain, url_query, utm_medium, utm_source, hostname),
          tuple(if(${getAttributionMatch(filters, parseFilters)}, 0, 1), created_at)
        ) as first,
        1 as tracked
      from website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and session_id in (select session_id from session_revenue)
        and not ${isImportedRevenue('event_name')}
      group by session_id
    ),
    attributed as (
      select
        session_revenue.value as value,
        first_event.tracked as tracked,
        tupleElement(first_event.first, 1) as referrer_domain,
        tupleElement(first_event.first, 2) as url_query,
        tupleElement(first_event.first, 3) as utm_medium,
        tupleElement(first_event.first, 4) as utm_source,
        tupleElement(first_event.first, 5) as hostname
      from session_revenue
      any left join first_event
        on first_event.session_id = session_revenue.session_id
    )
  `;

  if (type === 'referrer') {
    return rawQuery<{ name: string; value: number }[]>(
      `
      with
      ${filteredRevenueQuery},
      ${attributedQuery}
      select
        referrer_domain as "name",
        sum(value) as "value"
      from attributed
      group by referrer_domain
      order by value desc
      `,
      queryParams,
    );
  }

  return rawQuery<{ name: string; value: number }[]>(
    `
    with
    ${filteredRevenueQuery},
    ${attributedQuery},
    channels as (
      select
        ${channelPrefix('clickhouse')} as prefix,
        ${channelCase('clickhouse', true)} AS "name",
        value
      from attributed
    )

    select name, sum(value) value
    from channels
    group by name
    order by value desc
    `,
    queryParams,
  );
}

// Filters on a visit's traffic source. Other filters (path, event, location...) only select
// sessions and do not move the credit away from where the visit came from.
const ATTRIBUTION_FILTERS = [
  'referrer',
  'domain',
  'query',
  'utmSource',
  'utmMedium',
  'utmCampaign',
  'utmContent',
  'utmTerm',
];

// SQL condition that is true for events matching the traffic-source filters (always true
// when there are none). Its placeholders reuse the params of the full filter set.
function getAttributionMatch(
  filters: QueryFilters,
  parseFilters: (filters: Record<string, any>) => { filterQuery: string },
) {
  const attributionFilters = Object.fromEntries(
    Object.entries(filters).filter(
      ([key]) =>
        ['match', 'segmentKeys', 'segmentMatch'].includes(key) ||
        ATTRIBUTION_FILTERS.includes(key.replace(/\d+$/, '')),
    ),
  );

  return `(1 = 1 ${parseFilters(attributionFilters).filterQuery})`;
}
