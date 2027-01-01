import {
  BREAKDOWN_COLUMNS,
  BREAKDOWN_FIELDS,
  type BreakdownField,
  SESSION_BREAKDOWN_FIELDS,
} from '@/lib/constants';

/**
 * The column a goal or funnel breakdown groups by. The column is interpolated into SQL, so anything
 * outside the allow list throws before a query is built.
 */
export function getBreakdownColumn(field: string, report: string) {
  if (!(BREAKDOWN_FIELDS as readonly string[]).includes(field)) {
    throw new Error(`Unsupported ${report} breakdown field: ${field}`);
  }

  return BREAKDOWN_COLUMNS[field as BreakdownField];
}

/**
 * One row per session in `sessions` (a CTE with a session_id column) with the session's value for
 * `field` as `name`. Session attributes come from the session row; referrer, hostname and UTM tags
 * come from the session's first event in the date range, which is where a visit's source is.
 */
export function getRelationalBreakdownDims(field: BreakdownField, sessions: string) {
  const column = BREAKDOWN_COLUMNS[field];

  if (SESSION_BREAKDOWN_FIELDS.includes(field)) {
    return `
      select starts.session_id, coalesce(session.${column}, '') as name
      from (select distinct session_id from ${sessions}) starts
      join session on session.session_id = starts.session_id
        and session.website_id = {{websiteId::uuid}}`;
  }

  return `
      select distinct on (website_event.session_id) website_event.session_id,
        coalesce(website_event.${column}, '') as name
      from website_event
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        and website_event.session_id in (select session_id from ${sessions})
      order by website_event.session_id, website_event.created_at`;
}

/**
 * ClickHouse keeps every attribute on the event, so the value is taken from the session's first
 * event in the date range. Attributes can differ between a session's events, and that event holds
 * the visit's referrer and UTM tags.
 */
export function getClickhouseBreakdownDims(field: BreakdownField, sessions: string) {
  const column = BREAKDOWN_COLUMNS[field];

  return `
      select session_id, argMin(${column}, created_at) as name
      from website_event
      where website_id = {websiteId:UUID}
        and created_at between {startDate:DateTime64} and {endDate:DateTime64}
        and session_id in (select session_id from ${sessions})
      group by session_id`;
}
