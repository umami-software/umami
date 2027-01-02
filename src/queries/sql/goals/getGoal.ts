import clickhouse from '@/lib/clickhouse';
import { type BreakdownField, EVENT_TYPE } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import prisma from '@/lib/prisma';
import { getWildcardMatch } from '@/lib/search';
import { withoutFilter } from '@/lib/sql-filters';
import type { QueryFilters } from '@/lib/types';
import {
  getBreakdownColumn,
  getClickhouseBreakdownDims,
  getRelationalBreakdownDims,
} from '../breakdown';

export interface GoalParameters {
  startDate: Date;
  endDate: Date;
  type: string;
  value: string;
}

export interface GoalResult {
  num: number;
  total: number;
}

export interface GoalChartParameters extends GoalParameters {
  unit?: string;
  timezone?: string;
}

export interface GoalChartData {
  t: string;
  entered: number;
  converted: number;
}

export interface GoalSummaryData {
  completions: number;
  median: number | null;
}

export interface GoalBreakdownParameters extends GoalParameters {
  field: string;
}

export interface GoalBreakdownData {
  name: string;
  visitors: number;
  converted: number;
}

const GOAL_BREAKDOWN_LIMIT = 10;

export async function getGoal(
  ...args: [websiteId: string, params: GoalParameters, filters: QueryFilters]
): Promise<GoalResult> {
  const finalQuery = `
    select (select count(distinct session_id) from goal_events) as num,
      (select count(distinct session_id) from visits) as total`;

  return runQuery({
    [PRISMA]: () => relationalQuery(...args, finalQuery),
    [CLICKHOUSE]: () => clickhouseQuery(...args, finalQuery),
  }).then(results => results?.[0]);
}

// Sessions are bucketed by their first event; converted means they reached the goal.
export async function getGoalChart(
  ...args: [websiteId: string, parameters: GoalChartParameters, filters: QueryFilters]
): Promise<GoalChartData[]> {
  const [websiteId, parameters, filters] = args;
  const { unit = 'day', timezone = 'utc' } = parameters;

  const chartQuery = (dateQuery: string, countIf: (condition: string) => string) => `
    , starts AS (
      select session_id, min(created_at) as first_at
      from visits
      group by session_id
    )
    select ${dateQuery} as t,
      count(*) as entered,
      ${countIf('session_id in (select session_id from goal_events)')} as converted
    from starts
    group by t
    order by t`;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        websiteId,
        parameters,
        filters,
        chartQuery(
          prisma.getDateSQL('first_at', unit, timezone),
          condition => `sum(case when ${condition} then 1 else 0 end)`,
        ),
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        websiteId,
        parameters,
        filters,
        chartQuery(
          clickhouse.getDateSQL('first_at', unit, timezone),
          condition => `countIf(${condition})`,
        ),
      ),
  }).then((rows: any[]) =>
    rows.map(({ t, entered, converted }) => ({
      t,
      entered: Number(entered) || 0,
      converted: Number(converted) || 0,
    })),
  );
}

// Goal hits, and the lower median of whole seconds from a session's first event to its first hit.
export async function getGoalSummary(
  ...args: [websiteId: string, parameters: GoalParameters, filters: QueryFilters]
): Promise<GoalSummaryData> {
  const summaryQuery = (median: string) => `
    , starts AS (
      select session_id, min(created_at) as first_at
      from visits
      group by session_id
    )
    , reached AS (
      select session_id, min(created_at) as first_at
      from goal_events
      group by session_id
    )
    select (select count(*) from goal_events) as completions,
      (select ${median}
        from reached b
        join starts a on a.session_id = b.session_id) as median,
      (select count(*) from reached) as sessions`;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        ...args,
        summaryQuery(
          'percentile_disc(0.5) within group (order by floor(extract(epoch from (b.first_at - a.first_at))))',
        ),
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        ...args,
        summaryQuery("quantileExactLow(0.5)(dateDiff('second', a.first_at, b.first_at))"),
      ),
  }).then(([row]: any[]) => ({
    completions: Number(row?.completions) || 0,
    median: Number(row?.sessions) > 0 ? Number(row.median) : null,
  }));
}

// Visitors and converted visitors split by a session attribute, for its most common values.
export async function getGoalBreakdown(
  ...args: [websiteId: string, parameters: GoalBreakdownParameters, filters: QueryFilters]
): Promise<GoalBreakdownData[]> {
  const [websiteId, parameters, filters] = args;

  getBreakdownColumn(parameters.field, 'goal');
  const field = parameters.field as BreakdownField;

  const breakdownQuery = (dimsQuery: string, countIf: (condition: string) => string) => `
    , dims AS (${dimsQuery}
    )
    , top_dims AS (
      select name from dims group by name order by count(*) desc, name limit ${GOAL_BREAKDOWN_LIMIT}
    )
    select name,
      count(*) as visitors,
      ${countIf('session_id in (select session_id from goal_events)')} as converted
    from dims
    where name in (select name from top_dims)
    group by name`;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        websiteId,
        parameters,
        filters,
        breakdownQuery(
          getRelationalBreakdownDims(field, 'visits'),
          condition => `sum(case when ${condition} then 1 else 0 end)`,
        ),
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        websiteId,
        parameters,
        filters,
        breakdownQuery(
          getClickhouseBreakdownDims(field, 'visits'),
          condition => `countIf(${condition})`,
        ),
      ),
  }).then((rows: any[]) =>
    rows
      .map(({ name, visitors, converted }) => ({
        name,
        visitors: Number(visitors) || 0,
        converted: Number(converted) || 0,
      }))
      .sort((a, b) => b.visitors - a.visitors || a.name.localeCompare(b.name)),
  );
}

// The active filters decide which sessions are measured. Their visits and goal events are then read
// unfiltered, as a landing page's referrer or UTM tags are not on the events after it.
function getSessionQueries(
  websiteQuery: string,
  {
    filterQuery,
    dateQuery,
    cohortQuery,
    joinSessionQuery = '',
  }: Record<'filterQuery' | 'dateQuery' | 'cohortQuery', string> & { joinSessionQuery?: string },
) {
  if (!filterQuery && !cohortQuery) {
    return { sessionsQuery: '', sessionFilterQuery: '' };
  }

  return {
    sessionsQuery: `filtered_sessions AS (
      select distinct website_event.session_id as session_id
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where ${websiteQuery}
      ${dateQuery}
      ${filterQuery}
    ),
    `,
    sessionFilterQuery:
      'and website_event.session_id in (select session_id from filtered_sessions)',
  };
}

// Visits are every session in range; goal_events are the events that match the goal.
async function relationalQuery(
  websiteId: string,
  parameters: GoalParameters,
  filters: QueryFilters,
  finalQuery: string,
): Promise<any[]> {
  const { startDate, endDate, type, value } = parameters;
  const { rawQuery, parseFilters } = prisma;
  const eventType = type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const column = type === 'path' ? 'url_path' : 'event_name';

  const { operator, value: paramValue } = getWildcardMatch(value);

  const { dateQuery, queryParams, ...query } = parseFilters(
    {
      ...withoutFilter(filters, 'eventType'),
      websiteId,
      value: paramValue,
      startDate,
      endDate,
    },
    { negateBySession: true },
  );
  const { sessionsQuery, sessionFilterQuery } = getSessionQueries(
    'website_event.website_id = {{websiteId::uuid}}',
    { ...query, dateQuery },
  );

  return rawQuery(
    `
    WITH ${sessionsQuery}visits AS (
      select website_event.session_id, website_event.created_at
      from website_event
      where website_event.website_id = {{websiteId::uuid}}
      ${dateQuery}
      ${sessionFilterQuery}
    )
    , goal_events AS (
      select website_event.session_id, website_event.created_at
      from website_event
      where website_event.website_id = {{websiteId::uuid}}
        and website_event.event_type = ${eventType}
        and ${column} ${operator} {{value}}
        ${dateQuery}
        ${sessionFilterQuery}
    )
    ${finalQuery}
    `,
    queryParams,
  );
}

async function clickhouseQuery(
  websiteId: string,
  parameters: GoalParameters,
  filters: QueryFilters,
  finalQuery: string,
): Promise<any[]> {
  const { startDate, endDate, type, value } = parameters;
  const { rawQuery, parseFilters } = clickhouse;
  const eventType = type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;
  const column = type === 'path' ? 'url_path' : 'event_name';

  const { operator, value: paramValue } = getWildcardMatch(value);

  const { dateQuery, queryParams, ...query } = parseFilters(
    {
      ...withoutFilter(filters, 'eventType'),
      websiteId,
      value: paramValue,
      startDate,
      endDate,
    },
    { negateBySession: true },
  );
  const { sessionsQuery, sessionFilterQuery } = getSessionQueries('website_id = {websiteId:UUID}', {
    ...query,
    dateQuery,
  });

  return rawQuery(
    `
    WITH ${sessionsQuery}visits AS (
      select website_event.session_id as session_id, website_event.created_at as created_at
      from website_event
      where website_id = {websiteId:UUID}
        ${dateQuery}
        ${sessionFilterQuery}
    ),
    goal_events AS (
      select website_event.session_id as session_id, website_event.created_at as created_at
      from website_event
      where website_id = {websiteId:UUID}
        and website_event.event_type = ${eventType}
        and ${column} ${operator} {value:String}
        ${dateQuery}
        ${sessionFilterQuery}
    )
    ${finalQuery}
    `,
    queryParams,
  );
}

export interface GoalDefinition {
  id: string;
  type: string;
  value: string;
}

/**
 * Stats for many goals in one pass over the date range, for the goal list. The visitor total is
 * shared, since every goal is measured against the same visits; each goal's `num` is the sessions
 * with a matching event, matched exactly as getGoal's goal_events does. Keyed by goal id.
 */
export async function getGoalsStats(
  websiteId: string,
  goals: GoalDefinition[],
  parameters: { startDate: Date; endDate: Date },
  filters: QueryFilters,
): Promise<Record<string, GoalResult>> {
  if (!goals.length) {
    return {};
  }

  const matches = goals.map(({ type, value }, index) => {
    const { operator, value: paramValue } = getWildcardMatch(value);

    return {
      param: `goal${index}`,
      value: paramValue,
      // A constant from EVENT_TYPE, never user input, so it is inlined.
      eventType: type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent,
      column: type === 'path' ? 'url_path' : 'event_name',
      operator,
    };
  });

  const rows = await runQuery({
    [PRISMA]: () => relationalGoalsStatsQuery(websiteId, matches, parameters, filters),
    [CLICKHOUSE]: () => clickhouseGoalsStatsQuery(websiteId, matches, parameters, filters),
  });
  const row = rows?.[0] ?? {};
  const total = Number(row.total) || 0;

  return Object.fromEntries(
    goals.map(({ id }, index) => [id, { num: Number(row[`goal${index}`]) || 0, total }]),
  );
}

interface GoalMatch {
  param: string;
  value: string;
  eventType: number;
  column: string;
  operator: string;
}

// The goal's own event type filter goes in its match, so the shared scan keeps every visit.
async function relationalGoalsStatsQuery(
  websiteId: string,
  matches: GoalMatch[],
  { startDate, endDate }: { startDate: Date; endDate: Date },
  filters: QueryFilters,
): Promise<any[]> {
  const { rawQuery, parseFilters } = prisma;
  const { dateQuery, queryParams, ...query } = parseFilters(
    {
      ...withoutFilter(filters, 'eventType'),
      websiteId,
      startDate,
      endDate,
    },
    { negateBySession: true },
  );
  const { sessionsQuery, sessionFilterQuery } = getSessionQueries(
    'website_event.website_id = {{websiteId::uuid}}',
    { ...query, dateQuery },
  );

  const counts = matches
    .map(
      ({ param, eventType, column, operator }) =>
        `count(distinct case when event_type = ${eventType} and ${column} ${operator} {{${param}}}
          then session_id end) as ${param}`,
    )
    .join(',\n      ');

  return rawQuery(
    `
    WITH ${sessionsQuery}visits AS (
      select website_event.session_id, website_event.event_type,
        website_event.url_path, website_event.event_name
      from website_event
      where website_event.website_id = {{websiteId::uuid}}
      ${dateQuery}
      ${sessionFilterQuery}
    )
    select count(distinct session_id) as total,
      ${counts}
    from visits
    `,
    { ...queryParams, ...Object.fromEntries(matches.map(({ param, value }) => [param, value])) },
  );
}

async function clickhouseGoalsStatsQuery(
  websiteId: string,
  matches: GoalMatch[],
  { startDate, endDate }: { startDate: Date; endDate: Date },
  filters: QueryFilters,
): Promise<any[]> {
  const { rawQuery, parseFilters } = clickhouse;
  const { dateQuery, queryParams, ...query } = parseFilters(
    {
      ...withoutFilter(filters, 'eventType'),
      websiteId,
      startDate,
      endDate,
    },
    { negateBySession: true },
  );
  const { sessionsQuery, sessionFilterQuery } = getSessionQueries('website_id = {websiteId:UUID}', {
    ...query,
    dateQuery,
  });

  const counts = matches
    .map(
      ({ param, eventType, column, operator }) =>
        `uniqExactIf(session_id, event_type = ${eventType} and ${column} ${operator} {${param}:String}) as ${param}`,
    )
    .join(',\n      ');

  return rawQuery(
    `
    WITH ${sessionsQuery}visits AS (
      select website_event.session_id as session_id, website_event.event_type as event_type,
        website_event.url_path as url_path, website_event.event_name as event_name
      from website_event
      where website_id = {websiteId:UUID}
        ${dateQuery}
        ${sessionFilterQuery}
    )
    select uniqExact(session_id) as total,
      ${counts}
    from visits
    `,
    { ...queryParams, ...Object.fromEntries(matches.map(({ param, value }) => [param, value])) },
  );
}
