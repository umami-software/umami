import clickhouse from '@/lib/clickhouse';
import { EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import type { QueryFilters } from '@/lib/types';
import { isBounce, type VisitDialect, visitMeasures } from '@/lib/visit-sql';

export function runVisitQuery(
  name: string | undefined,
  build: (db: VisitDialect) => { sql: string; queryParams: Record<string, unknown> },
) {
  async function query(db: VisitDialect) {
    const { sql, queryParams } = build(db);
    const database = db === 'postgres' ? prisma : clickhouse;
    return database.rawQuery(sql, queryParams, name);
  }
  return runQuery({ [PRISMA]: () => query('postgres'), [CLICKHOUSE]: () => query('clickhouse') });
}

export function visitDuration(db: VisitDialect) {
  return db === 'postgres'
    ? prisma.getTimestampDiffSQL('first_time', 'last_time')
    : 'last_time - first_time';
}

export function visitTotals(
  db: VisitDialect,
  filters: QueryFilters,
  report: 'website' | 'breakdown' | 'expanded',
) {
  const pg = db === 'postgres';
  const distinct = (field: string) =>
    pg || report === 'breakdown' ? `count(distinct ${field})` : `uniq(${field})`;
  const sum = (field: string) =>
    pg && report === 'website' ? `cast(coalesce(sum(${field}), 0) as bigint)` : `sum(${field})`;
  const bounce = isBounce('view_count', 'custom_events');
  const bounces = pg ? `count(*) filter (where ${bounce})` : `countIf(${bounce})`;
  return `${sum('view_count')} as "${report === 'breakdown' ? 'views' : 'pageviews'}",
      ${distinct('session_id')} as "visitors",
      ${distinct('visit_id')} as "visits",
      ${filters.excludeBounce === true ? '0' : bounces} as "bounces",
      ${sum(visitDuration(db))} as "totaltime"`;
}

// Dimensions are SQL expressions supplied by the report. Each group gets its
// own visit, so a visit spanning two time buckets can contribute to both.
type Grouping =
  | 'total'
  | 'series'
  | { dimensions: Record<string, string>; joinSession: boolean; joinEntry?: boolean };

export function visitRows(
  db: VisitDialect,
  websiteId: string,
  filters: QueryFilters,
  group: Grouping,
) {
  const pg = db === 'postgres';
  const { unit = 'day', timezone = 'UTC' } = filters;
  const database = pg ? prisma : clickhouse;
  const parsed = pg
    ? prisma.parseFilters(
        { ...filters, websiteId },
        { joinSession: typeof group === 'object' && group.joinSession },
      )
    : clickhouse.parseFilters(
        { ...filters, websiteId },
        { bucketUnit: group === 'series' ? unit : undefined },
      );
  const hourly = typeof group === 'string' && 'useRawEvents' in parsed && !parsed.useRawEvents;
  const prefix = pg ? 'website_event.' : '';
  const { columns, having } = visitMeasures(hourly ? 'hourly' : db, prefix);
  const dimensions =
    group === 'series'
      ? { x: database.getDateSQL('website_event.created_at', unit, timezone) }
      : group === 'total'
        ? {}
        : group.dimensions;
  const keys = Object.keys(dimensions)
    .map(key => `"${key}"`)
    .join(', ');
  const projection = Object.entries(dimensions)
    .map(([key, expression]) => `${expression} as "${key}",`)
    .join(' ');
  const entryJoinQuery =
    typeof group === 'object' && group.joinEntry
      ? pg
        ? `join (
        select distinct on (visit_id)
          visit_id,
          url_path as entry_url_path
        from website_event
        where website_event.website_id = {{websiteId::uuid}}
          ${parsed.dateQuery}
          and website_event.event_type NOT IN (2, 5)
        order by visit_id, created_at asc
      ) entry_page
      on entry_page.visit_id = website_event.visit_id`
        : `join (
        select visit_id,
          argMin(url_path, created_at) as entry_url_path
        from website_event
        where website_id = {websiteId:UUID}
          ${parsed.dateQuery}
          and event_type NOT IN (2, 5)
        group by visit_id
      ) entry_page
      on entry_page.visit_id = website_event.visit_id`
      : '';
  const sql = `
    select ${projection}
      ${prefix}session_id, ${prefix}visit_id,
      ${columns}
    from ${hourly ? 'website_event_stats_hourly "website_event"' : 'website_event'}
    ${parsed.cohortQuery}
    ${parsed.excludeBounceQuery}
    ${'joinSessionQuery' in parsed ? parsed.joinSessionQuery : ''}
    ${entryJoinQuery}
    where ${prefix}website_id = ${pg ? '{{websiteId::uuid}}' : '{websiteId:UUID}'}
      ${parsed.dateQuery}
      and ${prefix}event_type != ${EVENT_TYPE.performance}
      ${parsed.filterQuery}
    group by ${keys ? `${keys},` : ''} ${prefix}session_id, ${prefix}visit_id
    having ${having}`;
  return { sql, keys, queryParams: parsed.queryParams };
}
