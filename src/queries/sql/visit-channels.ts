import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { type VisitDialect, viewTypes, visitMeasures } from '@/lib/visit-sql';
import { channelCase, channelPrefix } from './channel';

// Prefer the first classified view (including Direct), then the first view.
// AI traffic needs the entire entry row. ClickHouse can aggregate just its
// channel alongside the other measures without sorting the visit.
function entryOrder(db: VisitDialect) {
  // ClickHouse sorts UUIDs by their second half first. Canonical text matches
  // PostgreSQL's UUID order when two views have the same timestamp.
  const id = db === 'postgres' ? 'event_id' : 'toString(event_id)';
  return `case when channel != '' then 0 else 1 end, created_at, ${id}`;
}

export function entryRank(db: VisitDialect) {
  return `row_number() over (partition by session_id, visit_id order by ${entryOrder(db)})`;
}

export function visitChannels(
  db: VisitDialect,
  websiteId: string,
  filters: QueryFilters,
  mode: 'visitors' | 'expanded',
) {
  const pg = db === 'postgres';
  const expanded = mode === 'expanded';
  const parsed = (pg ? prisma : clickhouse).parseFilters({ ...filters, websiteId });
  const prefix = pg ? 'website_event.' : '';
  const events = `
    select ${prefix}session_id, ${prefix}visit_id, ${prefix}event_id, ${prefix}created_at,
      ${prefix}event_type, ${prefix}referrer_domain, ${prefix}url_query, ${prefix}utm_medium,
      ${prefix}utm_source, ${prefix}hostname,
      ${channelPrefix(db, pg ? 'website_event.utm_medium' : 'utm_medium')} as prefix
    from website_event
    ${parsed.cohortQuery}
    ${parsed.excludeBounceQuery}
    ${pg && 'joinSessionQuery' in parsed ? parsed.joinSessionQuery : ''}
    where ${prefix}website_id = ${pg ? '{{websiteId::uuid}}' : '{websiteId:UUID}'}
      and ${prefix}event_type ${expanded ? `!= ${EVENT_TYPE.performance}` : viewTypes}
      ${parsed.dateQuery}
      ${parsed.filterQuery}`;

  const measures = visitMeasures(db, '', pg ? 'window' : 'group');
  const channels = `
    select session_id, visit_id, event_id, created_at, event_type,
      ${channelCase(db)} as channel
      ${pg && expanded ? `, ${measures.columns}` : ''}
    from (${events}) as events
    ${pg && expanded ? 'window visit as (partition by session_id, visit_id)' : ''}`;

  // Window measures include custom events. Only views can supply the entry.
  const sql = pg
    ? `
    select *, coalesce(nullif(channel, ''), 'direct') as name
    from (
      select *, ${entryRank(db)} as entry_rank
      from (${channels}) as channels
      where event_type != ${EVENT_TYPE.customEvent}
    ) as ranked
    where entry_rank = 1`
    : `
    select session_id, visit_id,
      coalesce(nullIf(argMinIf(channel, tuple(${entryOrder(db)}), event_type != ${EVENT_TYPE.customEvent}), ''), 'direct') as name
      ${expanded ? `, ${measures.columns}` : ''}
    from (${channels}) as channels
    group by session_id, visit_id
    ${expanded ? `having ${measures.having}` : ''}`;

  return { sql, queryParams: parsed.queryParams };
}
