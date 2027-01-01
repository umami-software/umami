import { EVENT_TYPE } from './constants';

export type VisitDialect = 'postgres' | 'clickhouse';
type Source = VisitDialect | 'hourly';

const { customEvent, performance } = EVENT_TYPE;
export const viewTypes = `NOT IN (${customEvent}, ${performance})`;

// The hourly table preserves event_type and stores the view count per group.
// Only the presence of a custom event matters, so we never read event names.
function counts(source: Source, prefix: string) {
  const type = `${prefix}event_type`;
  if (source === 'postgres') {
    return {
      views: `sum(case when ${type} ${viewTypes} then 1 else 0 end)`,
      custom: `max(case when ${type} = ${customEvent} then 1 else 0 end)`,
    };
  }
  return {
    views: source === 'hourly' ? 'sum(views)' : `sumIf(1, ${type} ${viewTypes})`,
    custom: `countIf(${type} = ${customEvent})`,
  };
}

export function isBounce(views: string, custom: string) {
  return `${views} = 1 and ${custom} = 0`;
}

// Grouped reports and windowed entry reports measure the same events. The caller
// excludes performance events before grouping and keeps only visits with views.
export function visitMeasures(
  source: Source,
  prefix: '' | 'e.' | 'website_event.' = '',
  mode: 'group' | 'window' = 'group',
) {
  const window = mode === 'window' ? ' over visit' : '';
  const { views, custom } = counts(source, prefix);
  const first = source === 'hourly' ? 'min_time' : `${prefix}created_at`;
  const last = source === 'hourly' ? 'max_time' : `${prefix}created_at`;
  return {
    columns: `${views}${window} as view_count,
      ${custom}${window} as custom_events,
      min(${first})${window} as first_time,
      max(${last})${window} as last_time`,
    having: source === 'postgres' ? `${views} > 0` : 'view_count > 0',
  };
}

// Exclusion tests the entire visit in the requested range, before applying
// report filters or splitting it across dimensions and time buckets.
// A visit has one session, so its ID is enough. Joining on both IDs makes Postgres
// expect a single row and pick plans that run for minutes.
export function excludeBounceJoin(source: Source, dateQuery: string) {
  const pg = source === 'postgres';
  const { views, custom } = counts(source, '');
  return `join
    (select visit_id as exclude_visit_id
    from ${source === 'hourly' ? 'website_event_stats_hourly' : 'website_event'}
    where website_id = ${pg ? '{{websiteId::uuid}}' : '{websiteId:UUID}'}
      ${dateQuery}
      and event_type != ${performance}
    group by visit_id
    having ${views} > 0 and not (${isBounce(views, custom)})
    ) excludeBounce
    on excludeBounce.exclude_visit_id = website_event.visit_id
    `;
}
