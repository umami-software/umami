import clickhouse from '@/lib/clickhouse';
import { type BreakdownField, EVENT_TYPE, FUNNEL_FIELDS } from '@/lib/constants';
import { CLICKHOUSE, PRISMA, runQuery } from '@/lib/db';
import { getFreeFilterKey } from '@/lib/params';
import prisma from '@/lib/prisma';
import { containsPattern, getWildcardMatch } from '@/lib/search';
import type { QueryFilters } from '@/lib/types';
import {
  getBreakdownColumn,
  getClickhouseBreakdownDims,
  getRelationalBreakdownDims,
} from '../breakdown';

export interface FunnelStepFilter {
  source?: 'field';
  property: string;
  operator: string;
  value: string;
}

export interface FunnelStep {
  type: string;
  value: string;
  filters?: Array<FunnelStepFilter>;
}

export interface FunnelParameters {
  startDate: Date;
  endDate: Date;
  window: number;
  steps: Array<FunnelStep>;
  // Each step must be the very next pageview or custom event in the session.
  strict?: boolean;
}

export interface FunnelResult extends FunnelStep {
  visitors: number;
  previous: number;
  dropped: number;
  dropoff: number;
  remaining: number;
}

export interface FunnelChartParameters extends FunnelParameters {
  unit?: string;
  timezone?: string;
}

export interface FunnelChartData {
  t: string;
  entered: number;
  converted: number;
}

export interface FunnelTimesData {
  total: number | null;
  steps: Array<number | null>;
}

export interface FunnelBreakdownParameters extends FunnelParameters {
  field: string;
}

export interface FunnelBreakdownData {
  name: string;
  visitors: number[];
}

// The select after the level CTEs, so every funnel view shares the same step matching.
type FinalQuery = (levelCount: number) => string;

const FUNNEL_BREAKDOWN_LIMIT = 10;

const levelNumbers = (levelCount: number) => Array.from({ length: levelCount }, (_, i) => i + 1);

// Unmarked event properties must keep matching event data even when their names overlap fields.
function splitStepFilters(step: FunnelStep, params: Record<string, unknown>) {
  const fields: Record<string, { name: string; operator: string; value: string }> = {};
  const properties: FunnelStepFilter[] = [];
  for (const filter of step.filters ?? []) {
    if (step.type === 'event' && !filter.source) {
      properties.push(filter);
      continue;
    }
    const name = filter.property;
    if (!FUNNEL_FIELDS.includes(name)) throw new Error('Unsupported funnel field');
    fields[getFreeFilterKey({ ...params, ...fields }, name)] = { ...filter, name };
  }
  return { fields, properties };
}

// Path steps match only pageviews and event steps only custom events, so performance rows never count.
const stepEventType = (step: FunnelStep) =>
  step.type === 'path' ? EVENT_TYPE.pageView : EVENT_TYPE.customEvent;

const stepCountsQuery = (levelCount: number, union: string) =>
  levelNumbers(levelCount)
    .map(n => `select ${n} as level, count(distinct(session_id)) as count from level${n}`)
    .join(`\n${union} `);

export async function getFunnel(
  ...args: [websiteId: string, parameters: FunnelParameters, filters: QueryFilters]
): Promise<FunnelResult[]> {
  const [websiteId, parameters, filters] = args;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        websiteId,
        parameters,
        filters,
        levelCount => `${stepCountsQuery(levelCount, 'union')}\n    ORDER BY level;`,
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        websiteId,
        parameters,
        filters,
        levelCount =>
          `select *\n    from (\n      ${stepCountsQuery(levelCount, 'union all')}\n    ) ORDER BY level;`,
      ),
  }).then(formatResults(parameters.steps));
}

// Sessions are bucketed by when they entered the funnel; converted means reaching the last step.
export async function getFunnelChart(
  ...args: [websiteId: string, parameters: FunnelChartParameters, filters: QueryFilters]
): Promise<FunnelChartData[]> {
  const [websiteId, parameters, filters] = args;
  const { unit = 'day', timezone = 'utc' } = parameters;

  const chartQuery =
    (dateQuery: string, countIf: (condition: string) => string): FinalQuery =>
    levelCount =>
      `
    , starts AS (
      select session_id, min(created_at) as first_at
      from level1
      group by session_id
    )
    select ${dateQuery} as t,
      count(*) as entered,
      ${countIf(`session_id in (select session_id from level${levelCount})`)} as converted
    from starts
    group by t
    order by t;`;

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

// Lower median of whole seconds for each step and the whole funnel, timed between matched events,
// using each session's fastest matched conversion so separate attempts are never mixed.
export async function getFunnelTimes(
  ...args: [websiteId: string, parameters: FunnelParameters, filters: QueryFilters]
): Promise<FunnelTimesData> {
  const [websiteId, parameters, filters] = args;
  const levelCount = parameters.steps.length;
  // Level 0 is the whole funnel, from step 1 to the last step.
  // Each level row carries prev_at (its matched previous step event) and start_at (its matched step 1 event).
  const pairs: Array<[level: number, from: string, to: number]> = [
    ...levelNumbers(levelCount)
      .slice(1)
      .map((n): [number, string, number] => [n, 'prev_at', n]),
    [0, 'start_at', levelCount],
  ];

  const timesQuery =
    (median: string, seconds: (from: string) => string): FinalQuery =>
    () =>
      `
    ${pairs
      .map(
        ([level, from, to]) => `select ${level} as level,
      count(*) as sessions,
      ${median} as median
    from (
      select session_id, min(${seconds(from)}) as seconds
      from level${to}
      group by session_id
    ) t`,
      )
      .join('\n    union all\n    ')};`;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        websiteId,
        parameters,
        filters,
        timesQuery(
          'percentile_disc(0.5) within group (order by floor(seconds))',
          from => `extract(epoch from (created_at - ${from}))`,
        ),
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        websiteId,
        parameters,
        filters,
        timesQuery(
          'quantileExactLow(0.5)(seconds)',
          from => `dateDiff('second', ${from}, created_at)`,
        ),
      ),
  }).then((rows: any[]) => {
    const medianOf = (level: number) => {
      const row = rows.find(r => Number(r.level) === level);
      return row && Number(row.sessions) > 0 ? Number(row.median) : null;
    };

    return {
      total: medianOf(0),
      steps: levelNumbers(levelCount).map(n => (n > 1 ? medianOf(n) : null)),
    };
  });
}

// Visitors at each step split by a session attribute, for its most common values at step 1.
export async function getFunnelBreakdown(
  ...args: [websiteId: string, parameters: FunnelBreakdownParameters, filters: QueryFilters]
): Promise<FunnelBreakdownData[]> {
  const [websiteId, parameters, filters] = args;
  const levelCount = parameters.steps.length;

  getBreakdownColumn(parameters.field, 'funnel');
  const field = parameters.field as BreakdownField;

  const breakdownQuery =
    (dimsQuery: string): FinalQuery =>
    () =>
      `
    , dims AS (${dimsQuery}
    )
    , top_dims AS (
      select name from dims group by name order by count(*) desc, name limit ${FUNNEL_BREAKDOWN_LIMIT}
    )
    select l.level as level, d.name as name, count(distinct l.session_id) as count
    from (${levelNumbers(levelCount)
      .map(n => `select ${n} as level, session_id from level${n}`)
      .join('\n      union all ')}) l
    join dims d on d.session_id = l.session_id
    where d.name in (select name from top_dims)
    group by l.level, d.name;`;

  return runQuery({
    [PRISMA]: () =>
      relationalQuery(
        websiteId,
        parameters,
        filters,
        breakdownQuery(getRelationalBreakdownDims(field, 'level1')),
      ),
    [CLICKHOUSE]: () =>
      clickhouseQuery(
        websiteId,
        parameters,
        filters,
        breakdownQuery(getClickhouseBreakdownDims(field, 'level1')),
      ),
  }).then((rows: any[]) => {
    const byName = new Map<string, number[]>();

    for (const { level, name, count } of rows) {
      const visitors = byName.get(name) ?? Array(levelCount).fill(0);
      visitors[Number(level) - 1] = Number(count) || 0;
      byName.set(name, visitors);
    }

    return [...byName.entries()]
      .map(([name, visitors]) => ({ name, visitors }))
      .sort((a, b) => b.visitors[0] - a.visitors[0] || a.name.localeCompare(b.name));
  });
}

async function relationalQuery(
  websiteId: string,
  parameters: FunnelParameters,
  filters: QueryFilters,
  finalQuery: FinalQuery,
): Promise<any[]> {
  const { startDate, endDate, window, steps, strict } = parameters;
  const { rawQuery, getAddIntervalQuery, parseFilters } = prisma;
  const { filterQuery, joinSessionQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
  });
  const { levelOneQuery, levelQuery, params } = getFunnelQuery(steps, window);

  // Numbers every pageview and custom event of the entering sessions, before any filters,
  // so strict steps can require the next number.
  const orderedEventsQuery = strict
    ? `
          , ordered_events AS (
            select website_id, event_id, session_id, created_at, event_type, url_path, event_name,
              row_number() over (partition by session_id order by created_at, event_type desc, event_id) as seq
            from website_event
            where website_id = {{websiteId::uuid}}
              and created_at between {{startDate}} and {{endDate}}
              and event_type in (${EVENT_TYPE.pageView}, ${EVENT_TYPE.customEvent})
              and session_id in (select session_id from level1)
          )`
    : '';

  function buildExistsFilters(
    stepIndex: number,
    stepFilters: Array<FunnelStepFilter> | undefined,
    eventAlias: string,
    extraParams: Record<string, string>,
  ): string {
    if (!stepFilters?.length) return '';

    return stepFilters
      .map((f, fi) => {
        const keyParam = `f_${stepIndex}_${fi}_k`;
        const valParam = `f_${stepIndex}_${fi}_v`;
        extraParams[keyParam] = f.property;

        let op = '=';
        let val = f.value;
        if (f.operator === 'neq') op = '!=';
        else if (f.operator === 'c') {
          op = 'ilike';
          val = containsPattern(val);
        } else if (f.operator === 'dnc') {
          op = 'not ilike';
          val = containsPattern(val);
        }
        extraParams[valParam] = val;

        const alias = `_ed${stepIndex}_${fi}`;
        // Numeric rows (data_type = 2) store the value in number_value, so a
        // numeric equality filter compares against it directly: typing 19.99,
        // 19.990 or picking the 19.9900 suggestion all match the same row.
        // String rows and contains filters keep comparing string_value, and a
        // non-numeric filter value never reaches the numeric cast.
        const trimmed = val.trim();
        const isNumeric = (op === '=' || op === '!=') && /^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed);
        if (isNumeric) extraParams[valParam] = trimmed;
        // number_value is Decimal(19, 4) here and Decimal(22, 4) in
        // ClickHouse, so a filter with a non-zero digit past the fourth
        // decimal can never equal a numeric row. ClickHouse would otherwise
        // truncate it to scale 4 and match, so such a filter matches only
        // string rows for eq and every numeric row for neq, in both queries.
        const beyondScale = isNumeric && /[1-9]/.test((trimmed.split('.')[1] ?? '').slice(4));
        const condition = beyondScale
          ? `case when ${alias}.data_type = 2 then ${op === '=' ? 'false' : 'true'} else ${alias}.string_value ${op} {{${valParam}}} end`
          : isNumeric
            ? `case when ${alias}.data_type = 2 then ${alias}.number_value ${op} {{${valParam}::numeric}} else ${alias}.string_value ${op} {{${valParam}}} end`
            : `case when ${alias}.data_type = 2 then replace(${alias}.string_value, '.0000', '') else ${alias}.string_value end ${op} {{${valParam}}}`;

        return `and exists (
          select 1 from event_data ${alias}
          where ${alias}.website_event_id = ${eventAlias}.event_id
            and ${alias}.website_id = {{websiteId::uuid}}
            and ${alias}.created_at between {{startDate}} and {{endDate}}
            and ${alias}.data_key = {{${keyParam}}}
            and ${condition}
        )`;
      })
      .join('\n');
  }

  function getFunnelQuery(
    steps: Array<FunnelStep>,
    window: number,
  ): {
    levelOneQuery: string;
    levelQuery: string;
    params: Record<string, string>;
  } {
    const extraParams: Record<string, string> = {};

    const result = steps.reduce(
      (pv, cv, i) => {
        const levelNumber = i + 1;
        const isURL = cv.type === 'path';
        const column = isURL ? 'url_path' : 'event_name';
        const eventType = stepEventType(cv);

        const { operator, value: paramValue } = getWildcardMatch(cv.value);

        const alias = levelNumber === 1 ? 'website_event' : 'we';
        const { fields, properties } = splitStepFilters(cv, queryParams);
        let existsClause = buildExistsFilters(i, properties, alias, extraParams);
        if (Object.keys(fields).length) {
          const step = parseFilters(fields);
          Object.assign(queryParams, step.queryParams);
          existsClause += ` and ${alias}.event_id in (
            select website_event.event_id from website_event
            ${step.joinSessionQuery}
            where website_event.website_id = {{websiteId::uuid}}
              and website_event.created_at between {{startDate}} and {{endDate}}
              ${step.filterQuery}
          )`;
        }

        if (levelNumber === 1) {
          pv.levelOneQuery = `
          WITH level1 AS (
            select distinct website_event.session_id, website_event.created_at, website_event.event_id,
              website_event.created_at as start_at
            from website_event
            ${cohortQuery}
            ${joinSessionQuery}
            where website_event.website_id = {{websiteId::uuid}}
              and website_event.created_at between {{startDate}} and {{endDate}}
              and website_event.event_type = ${eventType}
              and ${column} ${operator} {{${i}}}
              ${filterQuery}
              ${existsClause}
          )`;
        } else {
          pv.levelQuery += `
          , level${levelNumber} AS (
            select we.session_id, we.created_at, we.event_id,
              max(l.created_at) as prev_at, max(l.start_at) as start_at
            from level${i} l
            ${
              strict
                ? `join ordered_events p
                on p.event_id = l.event_id
            join ordered_events we
                on we.session_id = p.session_id and we.seq = p.seq + 1`
                : `join website_event we
                on l.session_id = we.session_id and we.event_id != l.event_id`
            }
            where we.website_id = {{websiteId::uuid}}
                and we.created_at between l.created_at and ${getAddIntervalQuery(
                  `l.created_at `,
                  `${window} minute`,
                )}
                and we.event_type = ${eventType}
                and we.${column} ${operator} {{${i}}}
                and we.created_at >= {{startDate}}
                and we.created_at <= {{endDate}}
                ${existsClause}
            group by we.session_id, we.created_at, we.event_id
          )`;
        }

        pv.params[i] = paramValue;

        return pv;
      },
      {
        levelOneQuery: '',
        levelQuery: '',
        params: {} as Record<string, string>,
      },
    );

    return { ...result, params: { ...result.params, ...extraParams } };
  }

  return rawQuery(
    `
    ${levelOneQuery}
    ${orderedEventsQuery}
    ${levelQuery}
    ${finalQuery(steps.length)}
    `,
    {
      ...params,
      ...queryParams,
    },
  );
}

async function clickhouseQuery(
  websiteId: string,
  parameters: FunnelParameters,
  filters: QueryFilters,
  finalQuery: FinalQuery,
): Promise<any[]> {
  const { startDate, endDate, window, steps, strict } = parameters;
  const { rawQuery, parseFilters } = clickhouse;
  const { filterQuery, cohortQuery, queryParams } = parseFilters({
    ...filters,
    websiteId,
    startDate,
    endDate,
  });

  const { levelOneQuery, levelQuery, stepFilterQuery, params } = getFunnelQuery(steps, window);

  // Pairs every pageview and custom event of the entering sessions with the one right after it,
  // before any filters, so a strict step must be the event right after the previous step.
  // Distinct because rows can be duplicated. created_at is whole seconds here, and a click usually
  // lands in the same second as the page it opens, so on a tie custom events sort before pageviews.
  // ClickHouse recomputes a CTE at every reference, so each step joins this only once.
  const nextEventsQuery = strict
    ? `
          , next_events AS (
            select prev_event_id, session_id,
              next_event_id as event_id,
              next_url_path as url_path,
              next_referrer_path as referrer_path,
              next_event_name as event_name,
              next_event_type as event_type,
              next_created_at as created_at
            from (
              select event_id as prev_event_id, session_id,
                leadInFrame(event_id) over w as next_event_id,
                leadInFrame(url_path) over w as next_url_path,
                leadInFrame(referrer_path) over w as next_referrer_path,
                leadInFrame(event_name) over w as next_event_name,
                leadInFrame(event_type) over w as next_event_type,
                leadInFrame(created_at) over w as next_created_at
              from (
                select distinct event_id, session_id, url_path, referrer_path, event_name, event_type, created_at
                from website_event
                where website_id = {websiteId:UUID}
                  and created_at between {startDate:DateTime64} and {endDate:DateTime64}
                  and event_type in (${EVENT_TYPE.pageView}, ${EVENT_TYPE.customEvent})
                  and session_id in (select session_id from level1)
              )
              window w as (partition by session_id order by created_at, event_type desc, event_id
                rows between current row and 1 following)
            )
            -- The last event of a session has no next event.
            where next_event_type != 0
          )`
    : '';

  // The active filters decide who enters at step 1. Later steps follow those sessions unfiltered,
  // as a landing page's referrer or UTM tags are not on the events after it.
  const stepEventsQuery = strict
    ? ''
    : `
          , step_events AS (
            select distinct event_id, session_id, url_path, referrer_path, event_name, event_type, created_at
            from website_event
            where (${stepFilterQuery})
              and website_id = {websiteId:UUID}
              and created_at between {startDate:DateTime64} and {endDate:DateTime64}
              and session_id in (select session_id from level1)
          )`;

  function buildEventDataFilters(
    stepIndex: number,
    stepFilters: Array<FunnelStepFilter> | undefined,
    params: Record<string, string>,
    eventAlias: string,
  ): string {
    if (!stepFilters?.length) return '';

    return stepFilters
      .map((f, fi) => {
        const keyParam = `f_${stepIndex}_${fi}_k`;
        const valParam = `f_${stepIndex}_${fi}_v`;
        params[keyParam] = f.property;

        let op = '=';
        let val = f.value;
        if (f.operator === 'neq') op = '!=';
        else if (f.operator === 'c') {
          op = 'like';
          val = containsPattern(val);
        } else if (f.operator === 'dnc') {
          op = 'not like';
          val = containsPattern(val);
        }
        params[valParam] = val;

        // Same number_value comparison as the Postgres query above.
        const trimmed = val.trim();
        const isNumeric = (op === '=' || op === '!=') && /^-?(\d+(\.\d*)?|\.\d+)$/.test(trimmed);
        if (isNumeric) params[valParam] = trimmed;
        // See the Postgres query above: a non-zero digit past the fourth
        // decimal can never equal a Decimal(22, 4) numeric row and must not
        // be truncated to scale 4 by toDecimal128OrNull.
        const beyondScale = isNumeric && /[1-9]/.test((trimmed.split('.')[1] ?? '').slice(4));
        const condition = beyondScale
          ? `multiIf(data_type = 2, ${op === '=' ? 0 : 1}, string_value ${op} {${valParam}:String})`
          : isNumeric
            ? `multiIf(data_type = 2, number_value ${op} toDecimal128OrNull({${valParam}:String}, 4), string_value ${op} {${valParam}:String})`
            : `multiIf(data_type = 2, replaceAll(string_value, '.0000', ''), string_value) ${op} {${valParam}:String}`;

        return `and ${eventAlias}.event_id in (
          select event_id from event_data
          where website_id = {websiteId:UUID}
            and created_at between {startDate:DateTime64} and {endDate:DateTime64}
            and data_key = {${keyParam}:String}
            and ${condition}
        )`;
      })
      .join('\n');
  }

  function getFunnelQuery(
    steps: Array<FunnelStep>,
    window: number,
  ): {
    levelOneQuery: string;
    levelQuery: string;
    stepFilterQuery: string;
    params: Record<string, string>;
  } {
    const extraParams: Record<string, string> = {};

    const result = steps.reduce(
      (pv, cv, i) => {
        const levelNumber = i + 1;
        const isURL = cv.type === 'path';
        const column = isURL ? 'url_path' : 'event_name';
        const eventType = stepEventType(cv);

        const { operator, value: paramValue } = getWildcardMatch(cv.value);

        const eventAlias = levelNumber === 1 ? 'website_event' : 'y';
        const { fields, properties } = splitStepFilters(cv, queryParams);
        let eventDataClause = buildEventDataFilters(i, properties, extraParams, eventAlias);
        if (Object.keys(fields).length) {
          const step = parseFilters(fields);
          Object.assign(queryParams, step.queryParams);
          eventDataClause += ` and ${eventAlias}.event_id in (
            select event_id from website_event
            where website_id = {websiteId:UUID}
              and created_at between {startDate:DateTime64} and {endDate:DateTime64}
              ${step.filterQuery}
          )`;
        }

        if (levelNumber === 1) {
          pv.levelOneQuery = `
          WITH level1 AS (
            select distinct event_id, session_id, url_path, referrer_path, event_name, event_type, created_at,
              created_at as start_at
            from website_event
            ${cohortQuery}
            where website_id = {websiteId:UUID}
              and created_at between {startDate:DateTime64} and {endDate:DateTime64}
              and event_type = ${eventType}
              and ${column} ${operator} {param${i}:String}
              ${filterQuery}
              ${eventDataClause}
          )`;
        } else {
          pv.levelQuery += `\n
          , level${levelNumber} AS (
            select y.session_id as session_id,
                y.url_path as url_path,
                y.referrer_path as referrer_path,
                y.event_name as event_name,
                y.event_id as event_id,
                y.created_at as created_at,
                max(x.created_at) as prev_at,
                max(x.start_at) as start_at
            from level${i} x
            ${
              strict
                ? `join next_events y
            on y.prev_event_id = x.event_id`
                : `join step_events y
            on x.session_id = y.session_id`
            }
            where y.created_at between x.created_at and x.created_at + interval ${window} minute
                and y.event_type = ${eventType}
                and y.${column} ${operator} {param${i}:String}
                ${strict ? '' : 'and y.event_id != x.event_id'}
                ${eventDataClause}
            group by y.session_id, y.url_path, y.referrer_path, y.event_name, y.event_id, y.created_at
          )`;
          pv.stepFilterQuery += `${i > 1 ? 'or ' : ''}(event_type = ${eventType} and ${column} ${operator} {param${i}:String}) `;
        }

        pv.params[`param${i}`] = paramValue;

        return pv;
      },
      {
        levelOneQuery: '',
        levelQuery: '',
        stepFilterQuery: '',
        params: {} as Record<string, string>,
      },
    );

    return { ...result, params: { ...result.params, ...extraParams } };
  }

  return rawQuery(
    `
    ${levelOneQuery}
    ${stepEventsQuery}
    ${nextEventsQuery}
    ${levelQuery}
    ${finalQuery(steps.length)}
    `,
    {
      ...params,
      ...queryParams,
    },
  );
}

const formatResults = (steps: Array<FunnelStep>) => (results: unknown) => {
  return steps.map((step: FunnelStep, i: number) => {
    const visitors = Number(results[i]?.count) || 0;
    const previous = Number(results[i - 1]?.count) || 0;
    const dropped = previous > 0 ? previous - visitors : 0;
    const dropoff = 1 - visitors / previous;
    const remaining = visitors / Number(results[0].count);

    return {
      ...step,
      visitors,
      previous,
      dropped,
      dropoff,
      remaining,
    };
  });
};
