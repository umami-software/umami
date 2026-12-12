import { describe, expect, test } from 'vitest';
import clickhouse, { CLICKHOUSE_DATE_FORMATS } from './clickhouse';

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

describe('entry filter query', () => {
  test.each([
    ['equals', 'eq./pricing', 'entry_url_path IN {entry:Array(String)}'],
    ['not equals', 'neq./pricing', 'entry_url_path NOT IN {entry:Array(String)}'],
    ['contains', 'c./blog', 'positionCaseInsensitive(entry_url_path, {entry:String}) > 0'],
    [
      'does not contain',
      'dnc./blog',
      'positionCaseInsensitive(entry_url_path, {entry:String}) = 0',
    ],
    ['matches regex', 're.^/pricing', "match(entry_url_path, concat('(?i)', {entry:String}))"],
    [
      'does not match regex',
      'nre.^/pricing',
      "not match(entry_url_path, concat('(?i)', {entry:String}))",
    ],
  ])('matches the first non-event pageview of a visit for %s', (_label, value, condition) => {
    const sql = clickhouse.getFilterQuery({ entry: value });

    expect(sql).toContain('website_event.visit_id in (');
    expect(sql).toContain('argMin(url_path, created_at) as entry_url_path');
    expect(sql).toContain('and event_type NOT IN (2, 5)');
    expect(sql).toContain('group by visit_id');
    expect(sql).toContain(condition);
  });

  test('includes date bounds, timezone conversion, and formatted params in parseFilters', () => {
    const startDate = new Date('2026-01-01T00:00:00Z');
    const endDate = new Date('2026-01-02T00:00:00Z');
    const { filterQuery, queryParams } = clickhouse.parseFilters({
      websiteId: 'website-1',
      startDate,
      endDate,
      timezone: 'UTC',
      entry: 'eq./pricing',
    });

    expect(filterQuery).toContain(
      'and created_at between toTimezone({startDate:DateTime64},{timezone:String}) and toTimezone({endDate:DateTime64},{timezone:String})',
    );
    expect((queryParams as Record<string, any>).entry).toEqual(['/pricing']);
  });

  test('supports match any grouping and multiple entry filters', () => {
    const sql = clickhouse.getFilterQuery({
      match: 'any',
      entry: 'eq./pricing',
      entry1: 'c./blog',
      browser: 'eq.chrome',
    });

    expect(sql).toContain('and (\n  website_event.visit_id in (');
    expect(sql).toContain('positionCaseInsensitive(entry_url_path, {entry1:String}) > 0');
    expect(sql).toContain('or browser IN {browser:Array(String)}');
  });
});
