import { DATA_TYPE, FILTER_COLUMNS, OPERATORS } from './constants';
import {
  EVENT_PROPERTY_FILTER_PARAM,
  filtersArrayToObject,
  joinFilterValues,
  parseFilterValue,
  parseSessionPropertyFilters,
  parseUniversalEventPropertyFilters,
  SESSION_PROPERTY_FILTER_PARAM,
  serializeSessionPropertyFilters,
  serializeUniversalEventPropertyFilters,
} from './params';
import { isVisitorFilterParam } from './share';
import type { EventPropertyFilter, Filter, SessionPropertyFilter } from './types';
import { isEventsPagePath } from './url';

type Query = Record<string, string>;

export interface FilterSet {
  filters: Filter[];
  eventPropertyFilters: EventPropertyFilter[];
  sessionPropertyFilters: SessionPropertyFilter[];
  segment?: string;
  cohort?: string;
  match?: string;
  minDuration?: number;
  excludeBounce?: boolean;
}

export function fieldName(key: string) {
  return key.replace(/\d+$/, '');
}

function isField(key: string) {
  return Object.hasOwn(FILTER_COLUMNS, fieldName(key));
}

export function filterParameters(
  query: Query,
  pathname: string,
  allowed: boolean,
  includePagination = true,
  allowVisitorFilters = true,
) {
  const params: Query = { search: query.search };
  if (includePagination) {
    params.page = query.page;
    params.pageSize = query.pageSize;
  }
  if (allowed) {
    const events = isEventsPagePath(pathname);
    for (const key of Object.keys(query)) {
      if (!allowVisitorFilters && isVisitorFilterParam(key)) {
        continue;
      }

      if (
        isField(key) ||
        SESSION_PROPERTY_FILTER_PARAM.test(key) ||
        (events && EVENT_PROPERTY_FILTER_PARAM.test(key)) ||
        ['segment', 'cohort', 'excludeBounce', 'match'].includes(key)
      ) {
        params[key] = query[key];
      }
    }
  }
  return params;
}

export function readFilters(
  query: Query,
  pathname: string,
  allowed: boolean,
  allowVisitorFilters = true,
) {
  const params = filterParameters(query, pathname, allowed, false, allowVisitorFilters);
  const filters = Object.keys(params)
    .filter(isField)
    .map(name => {
      const { operator, value } = parseFilterValue(params[name]);
      return {
        name,
        type: fieldName(name),
        operator,
        value: Array.isArray(value) ? joinFilterValues(value) : value,
      };
    });
  return {
    filters,
    eventPropertyFilters: parseUniversalEventPropertyFilters(params),
    sessionPropertyFilters: parseSessionPropertyFilters(params),
    segment: params.segment,
    cohort: params.cohort,
    match: params.match,
    excludeBounce: !!params.excludeBounce,
    minDuration:
      pathname.endsWith('/replays') && query.minDuration !== undefined
        ? Number(getReplayMinDuration(query.minDuration))
        : undefined,
  };
}

// Navigation merges patches. Explicitly unset stale keys, including sparse indices.
function clearKeys(query: Query, matches: (key: string) => boolean) {
  return Object.fromEntries(
    Object.keys(query)
      .filter(matches)
      .map(key => [key, undefined]),
  );
}

function sessionPropertyPatch(query: Query, filters: SessionPropertyFilter[]) {
  return {
    ...clearKeys(query, key => SESSION_PROPERTY_FILTER_PARAM.test(key)),
    ...serializeSessionPropertyFilters(filters),
  };
}

function eventPropertyPatch(query: Query, filters: EventPropertyFilter[]) {
  return {
    ...clearKeys(query, key => EVENT_PROPERTY_FILTER_PARAM.test(key)),
    ...serializeUniversalEventPropertyFilters(filters),
  };
}

export function removePropertyFilter(query: Query, group: 'session' | 'event', index: number) {
  return group === 'session'
    ? sessionPropertyPatch(
        query,
        parseSessionPropertyFilters(query).filter((_, i) => i !== index),
      )
    : eventPropertyPatch(
        query,
        parseUniversalEventPropertyFilters(query).filter((_, i) => i !== index),
      );
}

export function replaceFilters(query: Query, pathname: string, next: FilterSet) {
  return {
    ...clearKeys(query, isField),
    ...filtersArrayToObject(next.filters),
    ...sessionPropertyPatch(query, next.sessionPropertyFilters),
    ...eventPropertyPatch(query, isEventsPagePath(pathname) ? next.eventPropertyFilters : []),
    segment: next.segment,
    cohort: next.cohort,
    match: next.match === 'any' ? 'any' : undefined,
    excludeBounce: next.excludeBounce ? 'true' : undefined,
    ...(pathname.endsWith('/replays') ? { minDuration: next.minDuration, page: 1 } : {}),
  };
}

export function filterLink(query: Query, type: string, value: string) {
  const keys = Object.keys(query).filter(key => fieldName(key) === type);
  const selectedKey = keys.find(key => {
    const filter = parseFilterValue(query[key]);
    return (
      filter.operator === OPERATORS.equals &&
      Array.isArray(filter.value) &&
      filter.value.includes(value)
    );
  });
  // Replace one occurrence and retain the user's other conditions on this field.
  const primaryKey = Object.hasOwn(query, type) ? type : (keys[0] ?? type);
  const key = selectedKey ?? primaryKey;
  return {
    active: keys.length > 0,
    selected: selectedKey !== undefined,
    params: value ? { [key]: `eq.${joinFilterValues([value])}` } : {},
  };
}

export const DEFAULT_REPLAY_MIN_DURATION = '5';

export function getReplayMinDuration(value: unknown): string {
  if (value === '0') {
    return '';
  }

  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    return DEFAULT_REPLAY_MIN_DURATION;
  }

  return Number(value) > 0 ? value : DEFAULT_REPLAY_MIN_DURATION;
}

export function addSessionProperty(
  query: Query,
  property: { propertyName: string; dataType: number },
  raw: string,
) {
  const { propertyName, dataType } = property;
  const operator = dataType === DATA_TYPE.array ? OPERATORS.contains : OPERATORS.equals;
  const value = operator === OPERATORS.equals ? joinFilterValues([raw]) : raw;
  const filters = parseSessionPropertyFilters(query);
  if (
    filters.some(
      f => f.propertyName === propertyName && f.operator === operator && f.value === value,
    )
  ) {
    return;
  }
  return sessionPropertyPatch(query, [...filters, { propertyName, dataType, operator, value }]);
}

export function segmentFilters({
  filters,
  sessionPropertyFilters,
  match,
}: Pick<FilterSet, 'filters' | 'sessionPropertyFilters' | 'match'>) {
  return {
    filters: filters.map(({ name, operator, value }) => ({
      name: fieldName(name),
      operator,
      value,
    })),
    sessionPropertyFilters,
    match: match === 'any' ? 'any' : undefined,
  };
}
