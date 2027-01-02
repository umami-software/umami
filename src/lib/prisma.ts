import { PrismaPg } from '@prisma/adapter-pg';
import { readReplicas } from '@prisma/extension-read-replicas';
import debug from 'debug';
import { type Prisma, PrismaClient } from '@/generated/prisma/client';
import { DEFAULT_PAGE_SIZE } from './constants';
import { compileFilters, propertyFilters } from './sql-filters';
import type { PropertyFilter, QueryFilters, QueryOptions } from './types';
import { excludeBounceJoin } from './visit-sql';

const log = debug('umami:prisma');

const PRISMA = 'prisma';

// Visitors of a shared page can filter by any regex, and a slow one keeps running after they leave.
const REGEX_QUERY_TIMEOUT = 30000;

const KEEP_ALIVE_DELAY_MILLIS = 60000;

// Node runs timers with a longer delay (about 24.8 days) immediately.
const MAX_TIMER_MILLIS = 2 ** 31 - 1;

const PRISMA_LOG_OPTIONS = {
  log: [
    {
      emit: 'event' as const,
      level: 'query' as const,
    },
  ],
};

export interface RawQueryExecutor {
  $executeRawUnsafe: (query: string, ...params: any[]) => unknown;
  $queryRawUnsafe: (query: string, ...params: any[]) => unknown;
}

export interface RawQueryClient extends RawQueryExecutor {
  $primary?: () => unknown;
  $replica?: () => unknown;
}

function isRawQueryExecutor(value: unknown): value is RawQueryExecutor {
  return (
    !!value &&
    typeof value === 'object' &&
    '$executeRawUnsafe' in value &&
    '$queryRawUnsafe' in value
  );
}

export function getRawQueryClient(
  client: RawQueryClient,
  {
    useReplica = false,
    write = false,
  }: {
    useReplica?: boolean;
    write?: boolean;
  } = {},
) {
  if (write) {
    const primary = typeof client.$primary === 'function' ? client.$primary() : null;
    return isRawQueryExecutor(primary) ? primary : client;
  }

  if (useReplica && typeof client.$replica === 'function') {
    const replica = client.$replica();

    if (isRawQueryExecutor(replica)) {
      return replica;
    }
  }

  return client;
}

// Always Z-suffixed so JS parses the already-shifted local value as an unambiguous
// instant instead of re-interpreting it in the runtime's own timezone.
const DATE_FORMATS = {
  minute: 'YYYY-MM-DD"T"HH24:MI:00"Z"',
  hour: 'YYYY-MM-DD"T"HH24:00:00"Z"',
  day: 'YYYY-MM-DD"T"HH24:00:00"Z"',
  month: 'YYYY-MM-01"T"HH24:00:00"Z"',
  year: 'YYYY-01-01"T"HH24:00:00"Z"',
};

const DATE_STRING_FORMATS = {
  utc: 'YYYY-MM-DD"T"HH24:MI:SS"Z"',
  second: 'YYYY-MM-DD"T"HH24:MI:SS"Z"',
};

function isUtcTimezone(timezone?: string) {
  return timezone?.toLowerCase() === 'utc';
}

function getAddIntervalQuery(field: string, interval: string): string {
  return `${field} + interval '${interval}'`;
}

function getDayDiffQuery(field1: string, field2: string): string {
  return `${field1}::date - ${field2}::date`;
}

function getCastColumnQuery(field: string, type: string): string {
  return `${field}::${type}`;
}

function getDateSQL(field: string, unit: string, timezone?: string): string {
  // Explicit `at time zone` even for UTC — `date_trunc` without one falls back to the
  // DB session's ambient TimeZone setting, which this app never pins.
  const tz = timezone && !isUtcTimezone(timezone) ? timezone : 'UTC';

  return `to_char(date_trunc('${unit}', ${field} at time zone '${tz}'), '${DATE_FORMATS[unit]}')`;
}

function getDateStringSQL(
  field: string,
  unit: keyof typeof DATE_STRING_FORMATS = 'utc',
  timezone?: string,
): string {
  const isUtc = !timezone || isUtcTimezone(timezone);
  const tz = isUtc ? 'UTC' : timezone;
  const format = isUtc ? DATE_STRING_FORMATS.utc : DATE_STRING_FORMATS[unit];

  return `to_char(${field} at time zone '${tz}', '${format}')`;
}

function getDateWeeklySQL(field: string, timezone?: string) {
  const tz = timezone && !isUtcTimezone(timezone) ? timezone : 'UTC';

  return `concat(extract(dow from (${field} at time zone '${tz}')), ':', to_char((${field} at time zone '${tz}'), 'HH24'))`;
}

export function getTimestampSQL(field: string) {
  return `floor(extract(epoch from ${field}))`;
}

function getTimestampDiffSQL(field1: string, field2: string): string {
  return `floor(extract(epoch from (${field2} - ${field1})))`;
}

function getCohortQuery(filterQuery?: string) {
  if (filterQuery === undefined) return '';

  return `join
    (select distinct website_event.session_id
    from website_event
    join session on session.session_id = website_event.session_id
      and session.website_id = website_event.website_id
    where website_event.website_id = {{websiteId}}
      and website_event.created_at between {{cohort_startDate}} and {{cohort_endDate}}
      ${filterQuery}
    ) cohort
    on cohort.session_id = website_event.session_id
    `;
}

function parseFilters(filters: Record<string, any>, options?: QueryOptions) {
  const { filterQuery, queryParams, dateQuery, cohortFilterQuery, joinSession } = compileFilters(
    'postgres',
    filters,
    options,
  );
  return {
    filterQuery,
    queryParams,
    dateQuery,
    cohortQuery: getCohortQuery(cohortFilterQuery),
    excludeBounceQuery:
      filters.excludeBounce === true ? excludeBounceJoin('postgres', dateQuery) : '',
    joinSessionQuery: joinSession
      ? 'inner join session on website_event.session_id = session.session_id and website_event.website_id = session.website_id'
      : '',
  };
}

function getPropertyFilterQuery(
  filters?: PropertyFilter[],
  type?: 'event' | 'session',
  timezone?: string,
) {
  return propertyFilters('postgres', filters, type, timezone);
}

async function executeRawQuery(
  sql: string,
  data: Record<string, any>,
  name?: string,
  write = false,
): Promise<any> {
  if (process.env.LOG_QUERY) {
    log('QUERY:\n', sql);
    log('PARAMETERS:\n', data);
    log('NAME:\n', name);
  }
  const params = [];
  const schema = getSchema();

  const query = sql?.replaceAll(/\{\{\s*(\w+)(::\w+)?\s*}}/g, (...args) => {
    const [, name, type] = args;

    const value = data[name];

    params.push(value);

    return `$${params.length}${type ?? ''}`;
  });

  const queryClient = getRawQueryClient(client, {
    useReplica: !!process.env.DATABASE_REPLICA_URL,
    write,
  });

  if (schema) {
    await queryClient.$executeRawUnsafe(`SET search_path TO "${schema}";`);
  }

  if (/~\*/.test(query)) {
    return (queryClient as PrismaClient).$transaction(
      async tx => {
        // Applies to this transaction only, and keeps a lower limit set on the database.
        await tx.$queryRawUnsafe(
          `select set_config(name, '${REGEX_QUERY_TIMEOUT}', true) from pg_settings
          where name = 'statement_timeout' and setting::int not between 1 and ${REGEX_QUERY_TIMEOUT}`,
        );

        return tx.$queryRawUnsafe(query, ...params);
      },
      // Prisma's own limits are shorter, so leave it to Postgres to stop the query.
      { maxWait: REGEX_QUERY_TIMEOUT, timeout: REGEX_QUERY_TIMEOUT * 2 },
    );
  }

  return queryClient.$queryRawUnsafe(query, ...params);
}

async function rawQuery(sql: string, data: Record<string, any>, name?: string): Promise<any> {
  return executeRawQuery(sql, data, name);
}

async function writeRawQuery(sql: string, data: Record<string, any>, name?: string): Promise<any> {
  return executeRawQuery(sql, data, name, true);
}

async function pagedQuery<T>(model: string, criteria: T, filters?: QueryFilters) {
  const { page = 1, pageSize, orderBy, sortDescending = false, search } = filters || {};
  const size = +pageSize || DEFAULT_PAGE_SIZE;

  // Independent queries; run concurrently (mirrors pagedRawQuery).
  const [data, count] = await Promise.all([
    client[model].findMany({
      ...criteria,
      ...{
        ...(size > 0 && { take: +size, skip: +size * (+page - 1) }),
        ...(orderBy && {
          orderBy: [
            {
              [orderBy]: sortDescending ? 'desc' : 'asc',
            },
          ],
        }),
      },
    }),
    client[model].count({ where: (criteria as any).where }),
  ]);

  return { data, count, page: +page, pageSize: size, orderBy, search };
}

async function pagedRawQuery(
  query: string,
  queryParams: Record<string, any>,
  filters: QueryFilters,
  name?: string,
  defaultOrderBy?: string,
) {
  const { page = 1, pageSize, orderBy, sortDescending = false } = filters;
  const size = +pageSize || DEFAULT_PAGE_SIZE;
  const offset = +size * (+page - 1);
  const direction = sortDescending ? 'desc' : 'asc';

  const statements = [
    orderBy ? `order by ${orderBy} ${direction}` : defaultOrderBy && `order by ${defaultOrderBy}`,
    +size > 0 && `limit ${+size} offset ${offset}`,
  ]
    .filter(n => n)
    .join('\n');

  const { maxResults } = filters;
  const countQuery = maxResults
    ? `select count(*) as num from (select 1 from (${query}) t limit ${+maxResults}) t2`
    : `select count(*) as num from (${query}) t`;

  // The count and page queries are independent; on large tables each can be
  // an expensive aggregation, so running them concurrently halves wall time.
  const [count, data] = await Promise.all([
    rawQuery(countQuery, queryParams).then(res => Number(res[0].num)),
    rawQuery(`${query}${statements}`, queryParams, name),
  ]);

  return {
    data,
    count,
    page: +page,
    pageSize: size,
    orderBy,
    isCapped: !!maxResults && +count >= +maxResults,
  };
}

function getSearchParameters(query: string, filters: Record<string, any>[]) {
  if (!query) return;

  const parseFilter = (filter: Record<string, any>) => {
    const [[key, value]] = Object.entries(filter);

    return {
      [key]:
        typeof value === 'string'
          ? {
              [value]: query,
              mode: 'insensitive',
            }
          : parseFilter(value),
    };
  };

  const params = filters.map(filter => parseFilter(filter));

  return {
    AND: {
      OR: params,
    },
  };
}

function transaction<T>(
  input: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: {
    maxWait?: number;
    timeout?: number;
    isolationLevel?: Prisma.TransactionIsolationLevel;
  },
): Promise<T>;
function transaction(input: any, options?: any): Promise<any>;
function transaction(input: any, options?: any) {
  return client.$transaction(input, options);
}

export function getSchema() {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is not set.');
  }

  const connectionUrl = new URL(databaseUrl);

  return connectionUrl.searchParams.get('schema');
}

function getNumber(value?: string, limit = Number.MAX_SAFE_INTEGER) {
  const number = Number(value || undefined);

  return Number.isFinite(number) && number >= 0 ? Math.min(number, limit) : undefined;
}

// Undefined options fall back to the defaults of pg-pool.
export function getPoolConfig(connectionString: string) {
  const keepAlive = ['1', 'true'].includes(process.env.DATABASE_POOL_KEEP_ALIVE);

  return {
    connectionString,
    min: getNumber(process.env.DATABASE_POOL_MIN),
    max: getNumber(process.env.DATABASE_POOL_MAX),
    idleTimeoutMillis: getNumber(process.env.DATABASE_POOL_IDLE_TIMEOUT_MILLIS, MAX_TIMER_MILLIS),
    connectionTimeoutMillis: getNumber(
      process.env.DATABASE_POOL_CONNECTION_TIMEOUT_MILLIS,
      MAX_TIMER_MILLIS,
    ),
    maxLifetimeSeconds: getNumber(
      process.env.DATABASE_POOL_MAX_LIFETIME_SECONDS,
      Math.floor(MAX_TIMER_MILLIS / 1000),
    ),
    // The first probe is otherwise left to the OS, which on Linux waits for two hours.
    ...(keepAlive && { keepAlive, keepAliveInitialDelayMillis: KEEP_ALIVE_DELAY_MILLIS }),
  };
}

function getClient() {
  const url = process.env.DATABASE_URL;
  const replicaUrl = process.env.DATABASE_REPLICA_URL;
  const logQuery = process.env.LOG_QUERY;

  if (!url) {
    throw new Error('DATABASE_URL is not set.');
  }

  const schema = getSchema();

  const baseAdapter = new PrismaPg(getPoolConfig(url), { schema });

  const baseClient = new PrismaClient({
    adapter: baseAdapter,
    errorFormat: 'pretty',
    ...(logQuery ? PRISMA_LOG_OPTIONS : {}),
  });

  if (logQuery) {
    baseClient.$on('query', log);
  }

  if (!replicaUrl) {
    log('Prisma initialized');
    globalThis[PRISMA] ??= baseClient;
    return baseClient;
  }

  const replicaAdapter = new PrismaPg(getPoolConfig(replicaUrl), { schema });

  const replicaClient = new PrismaClient({
    adapter: replicaAdapter,
    errorFormat: 'pretty',
    ...(logQuery ? PRISMA_LOG_OPTIONS : {}),
  });

  if (logQuery) {
    replicaClient.$on('query', log);
  }

  const extended = baseClient.$extends(
    readReplicas({
      replicas: [replicaClient],
    }),
  );

  log('Prisma initialized (with replica)');
  globalThis[PRISMA] ??= extended;

  return extended;
}

const client = (globalThis[PRISMA] || getClient()) as ReturnType<typeof getClient>;

export default {
  client,
  transaction,
  getAddIntervalQuery,
  getCastColumnQuery,
  getDayDiffQuery,
  getDateSQL,
  getDateStringSQL,
  getDateWeeklySQL,
  getPropertyFilterQuery,
  getSearchParameters,
  getTimestampDiffSQL,
  pagedQuery,
  pagedRawQuery,
  parseFilters,
  rawQuery,
  writeRawQuery,
};
