import { DATA_TYPE, FILTER_COLUMNS, OPERATORS, SESSION_COLUMNS } from './constants';
import { filtersObjectToArray, isEqualsOperator, splitFilterValues } from './params';
import { containsPattern } from './search';
import type { Operator, PropertyFilter, QueryFilters, QueryOptions } from './types';

type Dialect = 'postgres' | 'clickhouse';
type Params = Record<string, any>;
type PropertyType = 'event' | 'session';

// A pattern that refers back to a group, e.g. (a*)\1, can keep Postgres busy for minutes on a
// single value. ClickHouse doesn't support them either.
function hasBackReference(pattern: string) {
  return !!pattern.match(/\\[\s\S]/g)?.some(token => /[1-9]/.test(token));
}

// Keep the comparison and its binding together. Postgres LIKE needs an escaped
// pattern, while ClickHouse positionCaseInsensitive takes a literal substring.
function comparison(
  db: Dialect,
  column: string,
  operator: Operator,
  key: string,
  value: string | string[],
  params: Params,
  { eventType = false, nullable = false } = {},
) {
  const list = isEqualsOperator(operator);
  params[key] = list && !Array.isArray(value) ? [value] : value;

  if (db === 'clickhouse') {
    const type = eventType ? 'UInt32' : 'String';
    const ref = `{${key}:${type}}`;
    switch (operator) {
      case OPERATORS.equals:
        return `${column} IN {${key}:Array(${type})}`;
      case OPERATORS.notEquals:
        return `${column} NOT IN {${key}:Array(${type})}`;
      case OPERATORS.contains:
        return `positionCaseInsensitive(${column}, ${ref}) > 0`;
      case OPERATORS.doesNotContain:
        return `positionCaseInsensitive(${column}, ${ref}) = 0`;
      case OPERATORS.regex:
        return `match(${column}, concat('(?i)', ${ref}))`;
      case OPERATORS.notRegex:
        return `not match(${column}, concat('(?i)', ${ref}))`;
    }
  } else {
    if (
      (operator === OPERATORS.regex || operator === OPERATORS.notRegex) &&
      hasBackReference(String(value))
    ) {
      throw new Error('Back references are not supported in regex filters');
    }

    const ref = `{{${key}}}`;
    // Missing dimensions are NULL in Postgres and empty strings in ClickHouse.
    const negative = nullable ? `coalesce(${column}, '')` : column;
    switch (operator) {
      case OPERATORS.equals:
        return `${column} = ANY(${ref})`;
      case OPERATORS.notEquals:
        return `${negative} != ALL(${ref})`;
      case OPERATORS.contains:
      case OPERATORS.doesNotContain:
        params[key] = containsPattern(String(value));
        return operator === OPERATORS.contains
          ? `${column} ilike ${ref}`
          : `${negative} not ilike ${ref}`;
      case OPERATORS.regex:
        return `${column} ~* ${ref}`;
      case OPERATORS.notRegex:
        return `${negative} !~* ${ref}`;
    }
  }
  throw new Error('Unsupported field filter operator');
}

export function withoutFilter(filters: QueryFilters, field: keyof typeof FILTER_COLUMNS) {
  return Object.fromEntries(
    Object.entries(filters).filter(([key]) => key.replace(/\d+$/, '') !== field),
  );
}

function entryDateFilter(db: Dialect, filters: Params, isCohort: boolean) {
  if (isCohort) {
    const { cohort_startDate, cohort_endDate, timezone } = filters;
    if (!cohort_startDate) return '';
    const date = (key: string) => {
      if (db === 'postgres') return `{{${key}}}`;
      const ref = `{${key}:DateTime64}`;
      return timezone ? `toTimezone(${ref},{timezone:String})` : ref;
    };
    return cohort_endDate
      ? `and created_at between ${date('cohort_startDate')} and ${date('cohort_endDate')}`
      : `and created_at >= ${date('cohort_startDate')}`;
  }

  return dateFilter(db, filters, 'created_at');
}

function entryFilter(
  db: Dialect,
  operator: Operator,
  key: string,
  value: string | string[],
  filters: Params,
  params: Params,
  isCohort: boolean,
) {
  const pg = db === 'postgres';
  const condition = comparison(
    db,
    pg ? 'entry_page.url_path' : 'entry_url_path',
    operator,
    key,
    value,
    params,
    { nullable: true },
  );
  const dateQuery = entryDateFilter(db, filters, isCohort);

  if (pg) {
    return `website_event.visit_id in (
    select entry_page.visit_id
    from (
      select distinct on (visit_id)
        visit_id,
        url_path
      from website_event
      where website_id = {{websiteId::uuid}}
        ${dateQuery}
        and event_type NOT IN (2, 5)
      order by visit_id, created_at asc
    ) entry_page
    where ${condition}
  )`;
  }

  return `website_event.visit_id in (
    select visit_id
    from (
      select visit_id,
        argMin(url_path, created_at) as entry_url_path
      from website_event
      where website_id = {websiteId:UUID}
        ${dateQuery}
        and event_type NOT IN (2, 5)
      group by visit_id
    )
    where ${condition}
  )`;
}

function compileFields(db: Dialect, filters: Params, params: Params, options: QueryOptions = {}) {
  const active: string[] = [];
  const segment: string[] = [];
  const required: string[] = [];
  const cohortAny: string[] = [];
  const cohortRequired: string[] = [];
  let joinSession = !!options.joinSession;

  for (const filter of filtersObjectToArray(filters, options)) {
    const { name, operator, value } = filter;
    const key = filter.paramName ?? name;
    const cohort = name.startsWith('cohort_');
    const field = cohort ? name.slice('cohort_'.length) : name;
    const column = cohort ? FILTER_COLUMNS[field] : filter.column;
    if (typeof column !== 'string') continue;

    const session = SESSION_COLUMNS.includes(field);
    if (!cohort && (session || field === 'referrer')) joinSession = true;
    let clause: string;
    if (field === 'entry') {
      clause = entryFilter(db, operator, key, value, filters, params, cohort);
    } else {
      const defaultPrefix = db === 'postgres' ? (session ? 'session.' : 'website_event.') : '';
      const prefix =
        cohort || (db === 'postgres' && session)
          ? defaultPrefix
          : (options.prefix ?? defaultPrefix);
      const target = !cohort && options.columns?.[name] ? column : prefix + column;
      clause = comparison(db, target, operator, key, value, params, {
        eventType: field === 'eventType',
        nullable: field !== 'eventType',
      });

      // A self-referral cannot satisfy this condition. It must not veto another
      // condition in a match-any group.
      if (field === 'referrer') {
        const external =
          db === 'postgres'
            ? `(${target} != regexp_replace(${prefix}hostname, '^www.', '') or ${target} is null)`
            : `${target} != ${prefix}hostname`;
        clause = `(${clause} and ${external})`;
      }
    }

    if (cohort) {
      const any = filters.cohort_match === 'any' && key !== filters.cohort_actionName;
      (any ? cohortAny : cohortRequired).push(clause);
      continue;
    }

    const saved = filters.segmentKeys?.includes(key);
    const match = saved ? filters.segmentMatch : filters.match;
    if (match === 'any' && name !== 'eventType' && key !== filters.searchKey) {
      (saved ? segment : active).push(clause);
    } else {
      required.push(clause);
    }
  }

  function grouped(...groups: string[][]) {
    return groups.filter(group => group.length).map(group => `(\n  ${group.join('\n  or ')}\n)`);
  }
  function conjunction(clauses: string[]) {
    return clauses.map(clause => `and ${clause}`).join('\n');
  }

  return {
    filterQuery: conjunction([...grouped(active, segment), ...required]),
    cohortFilterQuery: Object.keys(filters).some(key => key.startsWith('cohort_'))
      ? conjunction([...grouped(cohortAny), ...cohortRequired])
      : undefined,
    joinSession,
  };
}

// Heatmaps filter their own paths directly. Other criteria select matching visits.
export function heatmapFilters(db: Dialect, filters: QueryFilters) {
  const { match, segmentKeys, segmentMatch, searchKey } = filters;
  const paths = Object.fromEntries(
    Object.entries(filters).filter(([key]) => /^path\d*$/.test(key)),
  );
  const queryParams = {};
  const { filterQuery } = compileFields(
    db,
    { ...paths, match, segmentKeys, segmentMatch, searchKey },
    queryParams,
    { columns: { path: 'h.url_path' } },
  );
  return { filterQuery, queryParams, visitFilters: withoutFilter(filters, 'path') };
}

export function valueSearch(db: Dialect, column: string, search?: string) {
  const params: Params = { search: db === 'postgres' ? containsPattern(search ?? '') : search };
  if (!search) return { searchQuery: '', params };
  const terms = search.split(',').filter(Boolean).slice(0, 5);
  if (!terms.length) return { searchQuery: '', params };
  const clauses = terms.map((term, i) =>
    comparison(
      db,
      column,
      OPERATORS.contains,
      terms.length === 1 ? 'search' : `search${i}`,
      term,
      params,
    ),
  );
  return {
    searchQuery: clauses.length === 1 ? `and ${clauses[0]}` : `AND (${clauses.join(' OR ')})`,
    params,
  };
}

export function dateFilter(
  db: Dialect,
  filters: QueryFilters,
  column = db === 'postgres' ? 'website_event.created_at' : 'created_at',
) {
  if (!filters.startDate) return '';
  const date = (key: string) => {
    if (db === 'postgres') return `{{${key}}}`;
    const ref = `{${key}:DateTime64}`;
    return filters.timezone ? `toTimezone(${ref},{timezone:String})` : ref;
  };
  return filters.endDate
    ? `and ${column} between ${date('startDate')} and ${date('endDate')}`
    : `and ${column} >= ${date('startDate')}`;
}

const numericOperators = new Map<Operator, string>([
  [OPERATORS.notEquals, '!='],
  [OPERATORS.greaterThan, '>'],
  [OPERATORS.lessThan, '<'],
  [OPERATORS.greaterThanEquals, '>='],
  [OPERATORS.lessThanEquals, '<='],
]);

function propertyCondition(
  db: Dialect,
  filter: PropertyFilter,
  key: string,
  params: Params,
  timezone?: string,
) {
  const { operator, value, dataType } = filter;
  const pg = db === 'postgres';
  if (!value) return;
  if (dataType === DATA_TYPE.number) {
    const number = Number(value);
    if (!Number.isFinite(number)) return;
    params[key] = number;
    const op = numericOperators.get(operator) ?? '=';
    return pg
      ? `cast(number_value as decimal) ${op} {{${key}}}`
      : `number_value ${op} {${key}:Float64}`;
  }
  if (dataType === DATA_TYPE.date) {
    params[key] = value;
    const op = operator === OPERATORS.before ? '<' : operator === OPERATORS.after ? '>' : '=';
    if (pg) {
      const zone = timezone && timezone.toLowerCase() !== 'utc' ? '{{timezone}}' : "'utc'";
      return `(date_value at time zone ${zone})::date ${op} {{${key}::date}}`;
    }
    const zone = timezone ? '{timezone:String}' : "'UTC'";
    return `toDate(toTimezone(date_value, ${zone})) ${op} {${key}:Date}`;
  }
  if (dataType === DATA_TYPE.array) {
    params[key] = value;
    const negate = operator === OPERATORS.contains ? '' : 'not ';
    return pg
      ? `${negate}exists (
          select 1 from jsonb_array_elements_text(
            case when data_type = ${DATA_TYPE.array} then string_value::jsonb else '[]'::jsonb end
          ) as array_item(value)
          where array_item.value = {{${key}}}
        )`
      : `${negate}has(JSONExtract(ifNull(string_value, '[]'), 'Array(String)'), {${key}:String})`;
  }

  if (isEqualsOperator(operator)) {
    const values = splitFilterValues(value).filter(Boolean);
    if (!values.length) return;
    return comparison(db, 'string_value', operator, key, values, params);
  }
  const op =
    operator === OPERATORS.regex ||
    operator === OPERATORS.notRegex ||
    operator === OPERATORS.contains
      ? operator
      : OPERATORS.doesNotContain;
  return comparison(db, 'string_value', op, key, value, params);
}

// Pivot queries use one subquery per property. Page-wide filters scan the
// property table once and require every condition within the same event/session.
export function propertyFilters(
  db: Dialect,
  filters: PropertyFilter[] = [],
  type: PropertyType = 'event',
  timezone?: string,
  scope: 'pivot' | 'page' = 'pivot',
) {
  const pg = db === 'postgres';
  const grouped = scope === 'page';
  const event = type === 'event';
  const prefix = grouped ? (event ? 'epf' : 'spf') : 'pf';
  const keys: string[] = [];
  const clauses: string[] = [];
  const params: Params = {};

  function subquery(predicate: string) {
    if (!event) {
      return pg
        ? `and exists (
          select 1 from session_data
          where website_id = website_event.website_id
            and session_id = website_event.session_id
            ${predicate}
        )`
        : `and tuple(website_event.website_id, website_event.session_id) in (
          select website_id, session_id from session_data final
          where website_id = {websiteId:UUID}
            ${predicate}
        )`;
    }
    const id = pg ? 'website_event_id' : 'event_id';
    const outer = pg || grouped ? 'website_event.event_id' : 'event_id';
    return `and ${outer} in (
      select ${id} from event_data
      where website_id = ${pg ? '{{websiteId::uuid}}' : '{websiteId:UUID}'}
        and created_at between ${pg ? '{{startDate}} and {{endDate}}' : '{startDate:DateTime64} and {endDate:DateTime64}'}
        ${predicate}
    )`;
  }

  filters.forEach((filter, i) => {
    if (!Number.isInteger(filter.dataType)) throw new Error('Invalid property data type');
    const condition = propertyCondition(db, filter, `${prefix}_val_${i}`, params, timezone);
    if (!condition) return;
    const key = `${prefix}_key_${i}`;
    params[key] = filter.propertyName;
    const ref = pg ? `{{${key}}}` : `{${key}:String}`;
    keys.push(ref);
    const clause = `data_key = ${ref} and data_type = ${filter.dataType} and ${condition}`;
    if (grouped) {
      clauses.push(pg ? `bool_or(${clause})` : `max(if(${clause}, 1, 0)) = 1`);
    } else {
      clauses.push(subquery(`and ${clause}`));
    }
  });

  if (!grouped || !clauses.length) return { sql: clauses.join('\n'), params };
  const group = event ? (pg ? 'website_event_id' : 'event_id') : 'website_id, session_id';
  return {
    sql: subquery(`and data_key in (${keys.join(', ')})
      group by ${group}
      having ${clauses.join('\n        and ')}`),
    params,
  };
}

export function compileFilters(db: Dialect, filters: Params, options?: QueryOptions) {
  const queryParams = { ...filters };
  const fields = compileFields(db, filters, queryParams, options);
  const event = propertyFilters(
    db,
    filters.eventPropertyFilters,
    'event',
    filters.timezone,
    'page',
  );
  const session = propertyFilters(
    db,
    filters.sessionPropertyFilters,
    'session',
    filters.timezone,
    'page',
  );
  return {
    ...fields,
    filterQuery: [fields.filterQuery, event.sql, session.sql].filter(Boolean).join('\n'),
    dateQuery: dateFilter(db, filters),
    queryParams: Object.assign(queryParams, event.params, session.params),
  };
}
