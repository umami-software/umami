import { DATA_TYPE, EVENT_COLUMNS, FILTER_COLUMNS, OPERATORS } from '@/lib/constants';
import type {
  EventPropertyFilter,
  Filter,
  Operator,
  PropertyFilter,
  QueryFilters,
  QueryOptions,
  SessionPropertyFilter,
} from '@/lib/types';

const VALID_OPERATORS: Operator[] = Object.values(OPERATORS);
const VALID_EVENT_DATA_TYPES = Object.values(DATA_TYPE);
export const EVENT_PROPERTY_FILTER_PARAM = /^epf\d+$/;
export const SESSION_PROPERTY_FILTER_PARAM = /^spf\d+$/;

function isValidEventDataType(value: number): value is (typeof VALID_EVENT_DATA_TYPES)[number] {
  return VALID_EVENT_DATA_TYPES.includes(value as (typeof VALID_EVENT_DATA_TYPES)[number]);
}

function resolveOperator(value?: string): Operator | undefined {
  if (!value) {
    return undefined;
  }

  return VALID_OPERATORS.find(operator => operator === value);
}

// Filters that match exact values hold a comma separated list, so commas inside a value are escaped.
export function joinFilterValues(values: string[]) {
  return values.map(value => String(value).replace(/[\\,]/g, '\\$&')).join(',');
}

export function splitFilterValues(value: string) {
  const values = [''];

  for (const token of value.match(/\\[\\,]|[\s\S]/g) ?? []) {
    if (token === ',') {
      values.push('');
    } else {
      values[values.length - 1] += token.length > 1 ? token[1] : token;
    }
  }

  return values;
}

export function parseFilterValue(param: any) {
  if (typeof param === 'string') {
    // Any other prefix belongs to the value, e.g. the referrer `t.co`.
    const operatorValues = VALID_OPERATORS.filter(
      operator => isEqualsOperator(operator) || isSearchOperator(operator),
    ).join('|');

    const regex = new RegExp(`^(${operatorValues})\\.(.*)$`);

    const [, operator, value] = param.match(regex) || [];

    const resolvedOperator = resolveOperator(operator) ?? OPERATORS.equals;
    const resolvedValue = value ?? param;

    if (resolvedOperator === OPERATORS.equals || resolvedOperator === OPERATORS.notEquals) {
      return { operator: resolvedOperator, value: splitFilterValues(resolvedValue) };
    }

    return { operator: resolvedOperator, value: resolvedValue };
  }

  if (Array.isArray(param)) {
    return { operator: OPERATORS.equals, value: param };
  }

  return { operator: OPERATORS.equals, value: [param] };
}

export function isEqualsOperator(operator: any) {
  return [OPERATORS.equals, OPERATORS.notEquals].includes(operator);
}

export function isSearchOperator(operator: any) {
  return [
    OPERATORS.contains,
    OPERATORS.doesNotContain,
    OPERATORS.regex,
    OPERATORS.notRegex,
  ].includes(operator);
}

export function filtersObjectToArray(filters: QueryFilters, options: QueryOptions = {}): Filter[] {
  if (!filters) {
    return [];
  }

  return Object.keys(filters).reduce((arr, key) => {
    const filter = filters[key];

    if (filter === undefined || filter === null) {
      return arr;
    }

    const baseName = key.replace(/\d+$/, '');
    const paramPrefix = options?.paramPrefix ?? '';
    const paramName = paramPrefix || key !== baseName ? `${paramPrefix}${key}` : undefined;

    // Object filters come from request bodies. Only operator and value are taken from the
    // client; everything else is derived server-side because it ends up in SQL text.
    if (filter?.name && filter?.value !== undefined) {
      return arr.concat({
        name: baseName,
        paramName,
        column: options?.columns?.[baseName] ?? FILTER_COLUMNS[baseName],
        operator: filter.operator,
        value: filter.value,
        prefix: options?.prefix,
      });
    }

    const { operator, value } = parseFilterValue(filter);

    return arr.concat({
      name: baseName,
      paramName,
      column: options?.columns?.[baseName] ?? FILTER_COLUMNS[baseName],
      operator,
      value,
      prefix: options?.prefix,
    });
  }, []);
}

// Filters on the same field are keyed path, path1, path2...
export function getFreeFilterKey(filters: Record<string, any>, name: string) {
  const baseName = name.replace(/\d+$/, '');
  let key = baseName;

  for (let i = 1; filters[key] !== undefined; i++) {
    key = `${baseName}${i}`;
  }

  return key;
}

// A table search narrows the active filters, so it must not replace one or be joined by `or`.
export function addSearchFilter(filters: QueryFilters, name: string, search: string) {
  const key = getFreeFilterKey(filters, name);

  filters[key] = `c.${search}`;
  filters.searchKey = key;
}

export function filtersArrayToObject(filters: Filter[] | null | undefined) {
  return (filters ?? []).reduce((obj, filter: Filter) => {
    const { name, operator, value } = filter;
    const list = Array.isArray(value) && isEqualsOperator(operator);

    obj[getFreeFilterKey(obj, name)] = `${operator}.${list ? joinFilterValues(value) : value}`;

    return obj;
  }, {});
}

function getPropertyFilterPrefix(key: string, prefixes: string[]) {
  return prefixes.find(prefix => key.startsWith(`${prefix}_`));
}

function decodePropertyName(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function encodePropertyName(value: string) {
  return encodeURIComponent(value).replaceAll('.', '%2E');
}

export function parsePropertyFilters(
  query: Record<string, any>,
  prefixes: string[] = ['pf'],
): PropertyFilter[] {
  return Object.entries(query).flatMap(([key, val]) => {
    const prefix = getPropertyFilterPrefix(key, prefixes);

    if (!prefix) {
      return [];
    }

    const stringValue = String(val);
    const withoutPrefix = key.slice(prefix.length + 1);
    // A name that ends in a digit or a dot is serialized with an explicit ".<index>" suffix, so its
    // own digits are kept. Other keys carry the index as bare trailing digits.
    const propertyName = /\.\d+$/.test(withoutPrefix)
      ? withoutPrefix.replace(/\.\d+$/, '')
      : withoutPrefix.replace(/\d+$/, '');
    const prefixedDotMatch = stringValue.match(/^(\d+)\.([^.]+)\.(.*)$/);
    const untypedDotMatch = stringValue.match(/^([^.]+)\.(.*)$/);
    const explicitDataType = prefixedDotMatch ? Number(prefixedDotMatch[1]) : undefined;
    const rawOperator = prefixedDotMatch ? prefixedDotMatch[2] : untypedDotMatch?.[1];
    const operator = resolveOperator(rawOperator);

    if (!operator || (explicitDataType !== undefined && !isValidEventDataType(explicitDataType))) {
      return [];
    }

    const value = prefixedDotMatch ? prefixedDotMatch[3] : untypedDotMatch?.[2];

    if (value === undefined) {
      return [];
    }

    return [
      {
        propertyName,
        dataType: explicitDataType ?? DATA_TYPE.string,
        operator,
        value,
      },
    ];
  });
}

export function parseEventPropertyFilters(query: Record<string, any>) {
  return parsePropertyFilters(query, ['pf']);
}

export function parseUniversalEventPropertyFilters(
  query: Record<string, any>,
): EventPropertyFilter[] {
  return Object.entries(query).flatMap(([key, val]) => {
    if (!EVENT_PROPERTY_FILTER_PARAM.test(key)) {
      return [];
    }

    const stringValue = String(val);
    const match = stringValue.match(/^(\d+)\.([^.]+)\.([^.]+)\.(.*)$/);
    const explicitDataType = match ? Number(match[1]) : undefined;
    const operator = resolveOperator(match?.[2]);
    const propertyName = match?.[3] ? decodePropertyName(match[3]) : undefined;
    const value = match?.[4];

    if (
      !propertyName ||
      !operator ||
      explicitDataType === undefined ||
      !isValidEventDataType(explicitDataType) ||
      value === undefined
    ) {
      return [];
    }

    return [
      {
        propertyName,
        dataType: explicitDataType,
        operator,
        value,
      },
    ];
  });
}

export function parseSessionPropertyFilters(query: Record<string, any>): SessionPropertyFilter[] {
  return Object.entries(query).flatMap(([key, val]) => {
    if (!SESSION_PROPERTY_FILTER_PARAM.test(key)) {
      return [];
    }

    const stringValue = String(val);
    const match = stringValue.match(/^(\d+)\.([^.]+)\.([^.]+)\.(.*)$/);
    const explicitDataType = match ? Number(match[1]) : undefined;
    const operator = resolveOperator(match?.[2]);
    const propertyName = match?.[3] ? decodePropertyName(match[3]) : undefined;
    const value = match?.[4];

    if (
      !propertyName ||
      !operator ||
      explicitDataType === undefined ||
      !isValidEventDataType(explicitDataType) ||
      value === undefined
    ) {
      return [];
    }

    return [
      {
        propertyName,
        dataType: explicitDataType,
        operator,
        value,
      },
    ];
  });
}

export function serializePropertyFilters(
  filters: PropertyFilter[],
  prefix = 'pf',
): Record<string, string> {
  const counts: Record<string, number> = {};
  return Object.fromEntries(
    filters.map(f => {
      const n = counts[f.propertyName] ?? 0;
      counts[f.propertyName] = n + 1;
      const index = /[\d.]$/.test(f.propertyName) ? `.${n}` : n > 0 ? n : '';
      return [`${prefix}_${f.propertyName}${index}`, `${f.dataType}.${f.operator}.${f.value}`];
    }),
  );
}

export function serializeEventPropertyFilters(filters: PropertyFilter[]) {
  return serializePropertyFilters(filters, 'pf');
}

export function serializeUniversalEventPropertyFilters(filters: EventPropertyFilter[]) {
  return Object.fromEntries(
    filters.map((filter, index) => [
      `epf${index}`,
      `${filter.dataType}.${filter.operator}.${encodePropertyName(filter.propertyName)}.${filter.value}`,
    ]),
  );
}

export function hasEventFilters(filters?: QueryFilters): boolean {
  if (!filters) {
    return false;
  }

  const keys = [...Object.keys(filters), ...Object.keys(filters.lockedFilters?.filters ?? {})];

  return keys.some(key => EVENT_COLUMNS.includes(key.replace(/\d+$/, '')));
}

export function serializeSessionPropertyFilters(filters: SessionPropertyFilter[]) {
  return Object.fromEntries(
    filters.map((filter, index) => [
      `spf${index}`,
      `${filter.dataType}.${filter.operator}.${encodePropertyName(filter.propertyName)}.${filter.value}`,
    ]),
  );
}
