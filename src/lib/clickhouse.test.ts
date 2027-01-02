import { createClient } from '@clickhouse/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import clickhouse, { CLICKHOUSE_DATE_FORMATS } from './clickhouse';
import { DATA_TYPE, OPERATORS } from './constants';

vi.mock('@clickhouse/client', () => ({
  createClient: vi.fn(() => ({
    query: async () => ({ json: async () => [] }),
  })),
}));

describe('CLICKHOUSE_DATE_FORMATS', () => {
  test('uses date format tokens compatible with ClickHouse 22.8 and newer', () => {
    expect(CLICKHOUSE_DATE_FORMATS).toMatchObject({
      utc: '%Y-%m-%dT%TZ',
      second: '%Y-%m-%dT%T',
      minute: '%Y-%m-%d %R:00',
    });
  });
});

describe('getDateSQL bucket formatting', () => {
  // Regression: getDateSQL used to return a native DateTime whose "iso" serialization
  // is a genuine UTC instant - unlike Postgres's already-shifted-but-Z-labeled value,
  // which the frontend assumes for every backend. formatDateTime makes it match.
  test('formats an explicit "Z" via formatDateTime instead of relying on native DateTime serialization', () => {
    expect(clickhouse.getDateSQL('website_event.created_at', 'hour', 'Asia/Tokyo')).toBe(
      `formatDateTime(date_trunc('hour', website_event.created_at, 'Asia/Tokyo'), '%Y-%m-%dT%H:00:00Z', 'Asia/Tokyo')`,
    );
  });

  test('omits the timezone argument to formatDateTime when no timezone is given', () => {
    expect(clickhouse.getDateSQL('website_event.created_at', 'day')).toBe(
      `formatDateTime(date_trunc('day', website_event.created_at), '%Y-%m-%dT00:00:00Z')`,
    );
  });

  test('covers every bucket unit with an explicit "Z"', () => {
    expect(clickhouse.getDateSQL('created_at', 'minute', 'UTC')).toBe(
      `formatDateTime(date_trunc('minute', created_at, 'UTC'), '%Y-%m-%dT%R:00Z', 'UTC')`,
    );
    expect(clickhouse.getDateSQL('created_at', 'month', 'UTC')).toBe(
      `formatDateTime(date_trunc('month', created_at, 'UTC'), '%Y-%m-01T00:00:00Z', 'UTC')`,
    );
    expect(clickhouse.getDateSQL('created_at', 'year', 'UTC')).toBe(
      `formatDateTime(date_trunc('year', created_at, 'UTC'), '%Y-01-01T00:00:00Z', 'UTC')`,
    );
  });
});

// Adding a filter next to a segment must never widen the result (#4869).
describe('parseFilters segment group', () => {
  const getFilterQuery = (filters: Record<string, any>) =>
    clickhouse.parseFilters(filters).filterQuery.replace(/\s+/g, ' ').trim();

  test('joins a match-any segment to the active filters by and', () => {
    expect(
      getFilterQuery({
        browser: 'eq.chrome',
        path: 'eq./pricing',
        path1: 'eq./signup',
        segmentKeys: ['path', 'path1'],
        segmentMatch: 'any',
      }),
    ).toBe(
      'and ( url_path IN {path:Array(String)} or url_path IN {path1:Array(String)} ) ' +
        'and browser IN {browser:Array(String)}',
    );
  });

  test('keeps a match-all segment required when the active filters match any', () => {
    expect(
      getFilterQuery({
        browser: 'eq.chrome',
        os: 'eq.Linux',
        path: 'eq./pricing',
        match: 'any',
        segmentKeys: ['path'],
      }),
    ).toBe(
      'and ( browser IN {browser:Array(String)} or os IN {os:Array(String)} ) ' +
        'and url_path IN {path:Array(String)}',
    );
  });
});

// A table search lists only matching rows, whatever the active filters match on.
test('parseFilters joins a table search by and when the active filters match any', () => {
  const { filterQuery } = clickhouse.parseFilters({
    path: 'eq./pricing',
    country: 'eq.US',
    path1: 'c.blog',
    match: 'any',
    searchKey: 'path1',
  });

  expect(filterQuery.replace(/\s+/g, ' ').trim()).toBe(
    'and ( url_path IN {path:Array(String)} or country IN {country:Array(String)} ) ' +
      'and positionCaseInsensitive(url_path, {path1:String}) > 0',
  );
});

// A value that contains a comma must reach the query as one value (#4926).
test('parseFilters keeps commas inside exact filter values', () => {
  const property = {
    propertyName: 'category',
    dataType: DATA_TYPE.string,
    operator: OPERATORS.equals,
    value: 'Shoes\\, Bags,Hats',
  } as const;
  const { queryParams } = clickhouse.parseFilters({
    title: 'eq.Shoes\\, Bags & More,Home',
    eventPropertyFilters: [property],
    sessionPropertyFilters: [property],
  });

  expect(queryParams).toMatchObject({ title: ['Shoes, Bags & More', 'Home'] });
  expect(
    Object.values(queryParams).filter(
      value => Array.isArray(value) && value[0] === 'Shoes, Bags' && value[1] === 'Hats',
    ),
  ).toHaveLength(2);
});

describe('CLICKHOUSE_URL credentials', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(createClient).mockClear();
    // The client is cached on globalThis outside production.
    delete globalThis.clickhouse;
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    delete globalThis.clickhouse;
  });

  test.each([
    ['plain', 'umami:secret', 'umami', 'secret'],
    ['percent-encoded', 'us%40er:p%40ss%2Fw%23rd', 'us@er', 'p@ss/w#rd'],
    ['not valid percent-encoding', 'umami:100%', 'umami', '100%'],
  ])('connects when they are %s', async (_, credentials, username, password) => {
    vi.stubEnv('CLICKHOUSE_URL', `http://${credentials}@localhost:8123/umami`);

    const { default: client } = await import('./clickhouse');
    await client.rawQuery('select 1');

    expect(createClient).toHaveBeenCalledWith({
      url: 'http://localhost:8123',
      database: 'umami',
      username,
      password,
    });
  });
});
