import type { AiTrafficReport } from '@/app/api/websites/[websiteId]/ai-traffic/schema';
import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { aiSignals, channelCase, channelPrefix } from './channel';

const PAGE_LIMIT = 500;

interface Aggregate {
  dimension: 'summary' | 'series' | 'providers' | 'pages' | 'channels' | 'methods';
  provider: string;
  bucket: string;
  landing: string;
  category: string;
  evidence: string;
  visits: number;
  visitors: number;
  total_visits: number;
  bounces: number;
  total_time: number;
  conversions: number;
}

export async function getAiTraffic(
  websiteId: string,
  filters: QueryFilters,
  conversion?: string,
): Promise<AiTrafficReport> {
  const ch = clickhouse.enabled;
  const db = ch ? 'clickhouse' : 'postgres';
  const database = ch ? clickhouse : prisma;
  const parsed = database.parseFilters({ ...filters, websiteId });
  const { filterQuery, cohortQuery, excludeBounceQuery, dateQuery, queryParams } = parsed;
  const joinSession = 'joinSessionQuery' in parsed ? parsed.joinSessionQuery : '';
  const site = ch ? '{websiteId:UUID}' : '{{websiteId::uuid}}';
  const range = ch
    ? '{startDate:DateTime64} and {endDate:DateTime64}'
    : '{{startDate}} and {{endDate}}';
  const { google, ad, provider } = aiSignals(db);
  const converted = conversion
    ? `max(case when e.event_type = ${EVENT_TYPE.customEvent} and e.event_name = ${ch ? '{conversion:String}' : '{{conversion}}'} then 1 else 0 end) over visit`
    : '0';
  const duration = ch
    ? "dateDiff('second', first_time, last_time)"
    : prisma.getTimestampDiffSQL('first_time', 'last_time');
  const bucket = database.getDateSQL('created_at', filters.unit || 'day', filters.timezone);
  // Filters select visits. Rank their pageviews before checking AI signals so later
  // clicks and conversion events cannot manufacture a new landing page.
  const eligible =
    filterQuery || cohortQuery || excludeBounceQuery
      ? `
    and (e.session_id, e.visit_id) in (
      select website_event.session_id, website_event.visit_id from website_event
      ${cohortQuery}
      ${excludeBounceQuery}
      ${joinSession}
      where website_event.website_id = ${site}
      ${dateQuery}
      ${filterQuery}
    )`
      : '';
  const sql = `
    with events as (
      select e.session_id, e.visit_id, e.event_id, e.created_at, e.event_type,
        e.url_path, e.referrer_domain, e.utm_source, e.utm_medium, e.hostname, e.url_query,
        min(e.created_at) over visit as first_time, max(e.created_at) over visit as last_time,
        count(*) over visit as actions,
        ${converted} as converted
      from website_event e
      where e.website_id = ${site} and e.created_at between ${range}
        and e.event_type in (${EVENT_TYPE.pageView}, ${EVENT_TYPE.customEvent})
        ${eligible}
      window visit as (partition by e.session_id, e.visit_id)
    ), pages as (
      select *, ${channelPrefix(db)} as prefix from events where event_type = ${EVENT_TYPE.pageView}
    ), classified as (
      select *, ${channelCase(db)} as channel from pages
    ), ranked as (
      select *, row_number() over (partition by session_id, visit_id
        order by case when channel != '' then 0 else 1 end, created_at, event_id) as rank_num
      from classified
    ), entries as (
      select session_id, count(*) over () as visit_count, ${bucket} as bucket,
        case when actions = 1 then 1 else 0 end as bounce, ${duration} as duration,
        coalesce(nullif(url_path, ''), '/') as landing, converted, channel, referrer_domain,
        ${provider(true)} as from_host, ${provider(false)} as from_tag,
        (${google} and channel = 'organicSearch') as google_ai, (${ad} and channel = 'paidAds') as chatgpt_ad
      from ranked where rank_num = 1
    ), attributed as (
      select session_id, visit_count, bucket, bounce, duration, landing, converted,
        case when chatgpt_ad then 'ChatGPT' when google_ai then 'Google'
          when from_host != '' then from_host else from_tag end as provider,
        case when channel = 'paidAds' then 'paid' when google_ai then 'search' else 'assistant' end as category,
        case when chatgpt_ad then 'oppref' when google_ai then 'googsrc'
          when from_host = '' then 'tag' when from_tag = '' then 'host'
          when from_tag = from_host then 'both' else 'conflict' end as evidence
      from entries
      where (channel = 'llm' and (from_host != '' or from_tag != '')) or google_ai
        or (channel = 'paidAds' and (chatgpt_ad or from_host != '' or (from_tag != '' and trim(coalesce(referrer_domain, '')) = '')))
    ), breakdowns as (
      select case
        when grouping(bucket) = 0 then 'series'
        when grouping(provider) = 0 then 'providers'
        when grouping(landing) = 0 then 'pages'
        when grouping(category) = 0 then 'channels'
        when grouping(evidence) = 0 then 'methods'
        else 'summary' end as dimension,
        provider, bucket, landing, category, evidence,
        count(*) as visits, count(distinct session_id) as visitors, max(visit_count) as total_visits,
        sum(bounce) as bounces, sum(duration) as total_time,
        sum(converted) as conversions
      from attributed
      group by grouping sets ((), (provider), (landing), (category), (evidence), (provider,bucket))
    )
    select * from (
      select *, row_number() over (partition by dimension order by visits desc, landing, provider, category, evidence, bucket) as position_in_group
      from breakdowns
    ) ranked_groups
    where dimension != 'pages' or position_in_group <= ${PAGE_LIMIT + 1}
    order by dimension, position_in_group`;
  const params = {
    ...queryParams,
    ...(conversion && { conversion }),
  };
  const rows: Aggregate[] = await database.rawQuery(sql, params);
  const metrics = (row?: Aggregate) => ({
    visits: Number(row?.visits || 0),
    ...(conversion && { conversions: Number(row?.conversions || 0) }),
  });
  const summary = rows.find(row => row.dimension === 'summary');
  const report: AiTrafficReport = {
    summary: {
      ...metrics(summary),
      visitors: Number(summary?.visitors || 0),
      shareOfVisits: Number(summary?.total_visits)
        ? (Number(summary.visits) / Number(summary.total_visits)) * 100
        : 0,
      bounces: Number(summary?.bounces || 0),
      totalTime: Number(summary?.total_time || 0),
    },
    series: [],
    providers: [],
    pages: [],
    channels: [],
    methods: [],
    truncated: false,
  };
  for (const row of rows) {
    const { dimension } = row;
    if (dimension === 'summary') continue;
    if (dimension === 'series') {
      report.series.push({ provider: row.provider, date: row.bucket, visits: Number(row.visits) });
      continue;
    }
    if (dimension === 'pages' && report.pages.length === PAGE_LIMIT) {
      report.truncated = true;
      continue;
    }
    const name = {
      providers: row.provider,
      pages: row.landing,
      channels: row.category,
      methods: row.evidence,
    }[dimension];
    report[dimension].push({ name, ...metrics(row) });
  }
  return report;
}
