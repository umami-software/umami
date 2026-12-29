import { expect, test } from 'vitest';
import {
  addSessionProperty,
  filterLink,
  filterParameters,
  readFilters,
  removePropertyFilter,
  replaceFilters,
  segmentFilters,
} from './filter-set';
import { filtersArrayToObject, filtersObjectToArray } from './params';
import { getQueryString } from './url';

const events = '/websites/1/events';
function navigate(query: object, patch: object) {
  return Object.fromEntries(new URLSearchParams(getQueryString({ ...query, ...patch })));
}

test('round trips repeated fields and match mode through a segment and the query parser', () => {
  const query = {
    title: 'eq.a\\,b',
    title7: 'c.c,d',
    referrer: 'docs.example.org',
    match: 'any',
    page: '3',
  };
  const current = readFilters(query, events, true);
  const saved = segmentFilters(current);
  expect(saved.match).toBe('any');
  expect(saved.filters.map(f => f.name)).toEqual(['title', 'title', 'referrer']);
  const next = navigate(query, replaceFilters(query, events, { ...current, ...saved }));
  expect(next).toEqual({
    title: query.title,
    title1: query.title7,
    referrer: 'eq.docs.example.org',
    match: 'any',
    page: '3',
  });
  expect(filtersObjectToArray(filtersArrayToObject(saved.filters))).toMatchObject([
    { operator: 'eq', value: ['a,b'] },
    { operator: 'c', value: 'c,d' },
    { operator: 'eq', value: ['docs.example.org'] },
  ]);
});

test('removing a property compacts sparse indices without clearing other groups', () => {
  const query = {
    spf1: '1.eq.plan.free',
    spf9: '1.eq.color.blue',
    epf2: '1.eq.size.large',
    segment: 's',
  };
  const next = navigate(query, removePropertyFilter(query, 'session', 0));
  expect(next).toEqual({ spf0: query.spf9, epf2: query.epf2, segment: 's' });
  expect(navigate(next, removePropertyFilter(next, 'event', 0))).toEqual({
    spf0: query.spf9,
    segment: 's',
  });
});
test('adding an exact session value escapes commas and skips duplicates', () => {
  const field = { propertyName: 'a.b', dataType: 1 };
  const next = navigate({}, addSessionProperty({}, field, 'a,b'));
  expect(readFilters(next, events, true).sessionPropertyFilters).toMatchObject([
    { propertyName: 'a.b', value: 'a\\,b' },
  ]);
  expect(addSessionProperty(next, field, 'a,b')).toBeUndefined();
});
test('replay edits discard stale event properties and reset pagination', () => {
  const query = { epf3: '1.eq.color.red', path1: 'eq.x', page: '4', search: 'foo', cohort: 'old' };
  const path = '/websites/1/replays';
  const current = readFilters(query, path, true);
  expect(current.eventPropertyFilters).toEqual([]);
  const next = navigate(
    query,
    replaceFilters(query, path, {
      ...current,
      filters: [],
      cohort: undefined,
      minDuration: 0,
      excludeBounce: true,
    }),
  );
  expect(next).toEqual({ page: '1', search: 'foo', minDuration: '0', excludeBounce: 'true' });
  expect(navigate({}, filterParameters(next, path, false))).toEqual({ page: '1', search: 'foo' });
});
test('a table link recognizes its exact selection, including repeated keys', () => {
  const { params } = filterLink({}, 'title', 'a,b');
  expect(filterLink(params, 'title', 'a,b').selected).toBe(true);
  expect(filterLink({ title1: params.title }, 'title', 'a,b').selected).toBe(true);
  expect(filterLink(params, 'title', 'a').selected).toBe(false);
});

test('edits sparse fields directly without losing repeated values or decoding twice', () => {
  const query = navigate({}, { path7: 'eq./a%2Fb', path9: 'c.docs', excludeBounce: 'true' });
  const current = readFilters(query, events, true);
  current.filters.push({ name: 'path', type: 'path', operator: 'eq', value: '/home' });
  expect(navigate(query, replaceFilters(query, events, current))).toEqual({
    path: query.path7,
    path1: query.path9,
    path2: 'eq./home',
    excludeBounce: 'true',
  });
  expect(filterLink(query, 'path', '/a%2Fb').selected).toBe(true);
  expect(navigate(query, filterLink(query, 'path', '/new').params)).toEqual({
    ...query,
    path7: 'eq./new',
  });
});

test('keeps a plain filter value that starts with a property operator prefix', () => {
  const current = readFilters({ referrer: 't.co', hostname: 's.example.com' }, events, true);
  expect(current.filters).toEqual([
    { name: 'referrer', type: 'referrer', operator: 'eq', value: 't.co' },
    { name: 'hostname', type: 'hostname', operator: 'eq', value: 's.example.com' },
  ]);
});
