import { type ClickHouseClient, createClient } from '@clickhouse/client';
import { formatInTimeZone } from 'date-fns-tz';
import debug from 'debug';
import { CLICKHOUSE } from '@/lib/db';
import { getEventSource, type RollupOptions } from './clickhouse-rollup';
import { DEFAULT_PAGE_SIZE } from './constants';
import { compileFilters, propertyFilters } from './sql-filters';
import type { PropertyFilter, QueryFilters, QueryOptions } from './types';

export const CLICKHOUSE_DATE_FORMATS = {
  // %i is unsupported by ClickHouse before v23.4. %T and %R work on both
  // older and newer versions while retaining the intended ISO time format.
  utc: '%Y-%m-%dT%TZ',
  second: '%Y-%m-%dT%T',
  minute: '%Y-%m-%d %R:00',
  hour: '%Y-%m-%d %H:00:00',
  day: '%Y-%m-%d',
  month: '%Y-%m-01',
  year: '%Y-01-01',
};

// Always Z-suffixed so JS parses the already-shifted local value as an unambiguous
// instant instead of re-interpreting it in the runtime's own timezone. Matches
// Postgres's getDateSQL convention - see prisma.ts's DATE_FORMATS.
const CLICKHOUSE_BUCKET_FORMATS = {
  minute: '%Y-%m-%dT%R:00Z',
  hour: '%Y-%m-%dT%H:00:00Z',
  day: '%Y-%m-%dT00:00:00Z',
  month: '%Y-%m-01T00:00:00Z',
  year: '%Y-01-01T00:00:00Z',
};

const log = debug('umami:clickhouse');

let clickhouse: ClickHouseClient;
const enabled = Boolean(process.env.CLICKHOUSE_URL);

function getClient() {
  const clickhouseUrl = process.env.CLICKHOUSE_URL;

  if (!clickhouseUrl) {
    throw new Error('CLICKHOUSE_URL is not set.');
  }

  const {
    hostname,
    port,
    pathname,
    protocol,
    username = 'default',
    password,
  } = new URL(clickhouseUrl);

  const client = createClient({
    url: `${protocol}//${hostname}:${port}`,
    database: pathname.replace('/', ''),
    username: username,
    password,
  });

  if (process.env.NODE_ENV !== 'production') {
    globalThis[CLICKHOUSE] = client;
  }

  log('Clickhouse initialized');

  return client;
}

function getUTCString(date?: Date | string | number) {
  return formatInTimeZone(date || new Date(), 'UTC', 'yyyy-MM-dd HH:mm:ss');
}

// ClickHouse time zone names are case-sensitive: several callers default to the
// lowercase "utc" that Postgres accepts but ClickHouse rejects. Intl accepts any
// casing and returns the canonical IANA name.
function normalizeTimezone(timezone?: string) {
  if (!timezone) {
    return timezone;
  }

  try {
    return Intl.DateTimeFormat(undefined, { timeZone: timezone }).resolvedOptions().timeZone;
  } catch {
    return timezone;
  }
}

function getDateStringSQL(data: any, unit: string = 'utc', timezone?: string) {
  const tz = normalizeTimezone(timezone);

  if (tz) {
    return `formatDateTime(${data}, '${CLICKHOUSE_DATE_FORMATS[unit]}', '${tz}')`;
  }

  return `formatDateTime(${data}, '${CLICKHOUSE_DATE_FORMATS[unit]}')`;
}

function getDateSQL(field: string, unit: string, timezone?: string) {
  const tz = normalizeTimezone(timezone);
  const format = CLICKHOUSE_BUCKET_FORMATS[unit];

  if (tz) {
    return `formatDateTime(date_trunc('${unit}', ${field}, '${tz}'), '${format}', '${tz}')`;
  }
  return `formatDateTime(date_trunc('${unit}', ${field}), '${format}')`;
}

function getCohortQuery(filterQuery?: string) {
  if (filterQuery === undefined) return '';

  return `join (
      select distinct session_id as cohort_session_id
      from website_event
      where website_id = {websiteId:UUID}
      and created_at between {cohort_startDate:DateTime64} and {cohort_endDate:DateTime64}
      ${filterQuery}
    ) as cohort
      on cohort.cohort_session_id = website_event.session_id
    `;
}

function getExcludeBounceQuery(table: ReturnType<typeof getEventSource>) {
  // Raw events count the same views and custom events as the hourly rollup's columns.
  const raw = table === 'website_event';
  const views = raw ? 'sumIf(1, event_type != 2)' : 'sum(views)';
  const customEvents = raw
    ? 'countIf(event_type = 2)'
    : 'sumIf(length(event_name), event_type = 2)';

  return `join
    (select session_id as exclude_session_id, visit_id as exclude_visit_id
    from ${table}
    where website_id = {websiteId:UUID}
      and created_at between {startDate:DateTime64} and {endDate:DateTime64}
      and event_type != 5
    group by session_id, visit_id
    having ${views} > 1
      or (
        ${views} = 1
        and ${customEvents} > 0
      )
    ) excludeBounce
    on excludeBounce.exclude_session_id = website_event.session_id
      and excludeBounce.exclude_visit_id = website_event.visit_id
    `;
}

function parseFilters(filters: Record<string, any>, options?: QueryOptions & RollupOptions) {
  if (filters.timezone) filters = { ...filters, timezone: normalizeTimezone(filters.timezone) };
  const { filterQuery, queryParams, dateQuery, cohortFilterQuery } = compileFilters(
    'clickhouse',
    filters,
    options,
  );
  const cohortQuery = getCohortQuery(cohortFilterQuery);
  const source = getEventSource(filters, options, !!(filterQuery || cohortQuery));
  return {
    useRawEvents: source === 'website_event',
    filterQuery,
    queryParams,
    dateQuery,
    cohortQuery,
    excludeBounceQuery: filters.excludeBounce === true ? getExcludeBounceQuery(source) : '',
  };
}

function getPropertyFilterQuery(
  filters?: PropertyFilter[],
  type?: 'event' | 'session',
  timezone?: string,
) {
  return propertyFilters('clickhouse', filters, type, timezone);
}

async function pagedRawQuery(
  query: string,
  queryParams: Record<string, any>,
  filters: QueryFilters,
  name?: string,
) {
  const { page = 1, pageSize, orderBy, sortDescending = false, search } = filters;
  const size = +pageSize || DEFAULT_PAGE_SIZE;
  const offset = +size * (+page - 1);
  const direction = sortDescending ? 'desc' : 'asc';

  const statements = [
    orderBy && `order by ${orderBy} ${direction}`,
    +size > 0 && `limit ${+size} offset ${+offset}`,
  ]
    .filter(n => n)
    .join('\n');

  const { maxResults } = filters;
  const countQuery = maxResults
    ? `select count(*) as num from (select 1 from (${query}) t limit ${+maxResults}) t2`
    : `select count(*) as num from (${query}) t`;

  const count = await rawQuery(countQuery, queryParams).then(res => res[0].num);
  const data = await rawQuery(`${query}${statements}`, queryParams, name);

  return {
    data,
    count,
    page: +page,
    pageSize: size,
    orderBy,
    search,
    isCapped: !!maxResults && +count >= +maxResults,
  };
}

async function rawQuery<T = unknown>(
  query: string,
  params: Record<string, unknown> = {},
  name?: string,
): Promise<T> {
  if (process.env.LOG_QUERY) {
    log({ query, params, name });
  }

  await connect();

  const resultSet = await clickhouse.query({
    query: query,
    query_params: params,
    format: 'JSONEachRow',
    clickhouse_settings: {
      date_time_output_format: 'iso',
      output_format_json_quote_64bit_integers: 0,
    },
  });

  return (await resultSet.json()) as T;
}

async function insert(table: string, values: any[]) {
  await connect();

  return clickhouse.insert({ table, values, format: 'JSONEachRow' });
}

async function findUnique(data: any[]) {
  if (data.length > 1) {
    throw `${data.length} records found when expecting 1.`;
  }

  return findFirst(data);
}

async function findFirst(data: any[]) {
  return data[0] ?? null;
}

async function connect() {
  if (enabled && !clickhouse) {
    clickhouse = globalThis[CLICKHOUSE] || getClient();
  }

  return clickhouse;
}

export default {
  enabled,
  client: clickhouse,
  log,
  connect,
  getDateStringSQL,
  getDateSQL,
  getPropertyFilterQuery,
  getUTCString,
  parseFilters,
  pagedRawQuery,
  findUnique,
  findFirst,
  rawQuery,
  insert,
};
