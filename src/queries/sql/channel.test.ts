import { describe, expect, test, vi } from 'vitest';
import { GROUPED_DOMAINS } from '@/lib/constants';
import { channelCase } from './channel';
import {
  toClickHouseGroupedReferrer,
  toPostgresGroupedReferrer,
} from './pageviews/getPageviewExpandedMetrics';

vi.mock('@/lib/prisma', () => ({ default: {} }));
vi.mock('@/lib/clickhouse', () => ({ default: {} }));

type Row = { referrer_domain?: string; url_query?: string };

// Evaluates the substring conditions of one generated `when` line for a row.
function isMatch(sql: string, row: Row) {
  const value = (expression: string) =>
    expression
      .replace(/^concat\((.*)\)$/, '$1')
      .split(', ')
      .map(part => (part.startsWith("'") ? part.slice(1, -1) : (row[part as keyof Row] ?? '')))
      .join('')
      .toLowerCase();

  const postgres = [...sql.matchAll(/(concat\([^)]*\)|\w+) ilike '%(.*?)%'/g)].map(
    ([, field, pattern]) => [field, [pattern.replaceAll('\\', '')]] as const,
  );
  const clickhouse = [
    ...sql.matchAll(/multiSearchAny\(lower\((concat\([^)]*\)|\w+)\), \[(.*?)\]\)/g),
  ].map(([, field, list]) => [field, list.split(', ').map(item => item.slice(1, -1))] as const);

  return [...postgres, ...clickhouse].some(([field, patterns]) =>
    patterns.some(pattern => value(field).includes(pattern)),
  );
}

describe.each(['postgres', 'clickhouse'] as const)('%s channel rules', db => {
  const rule = (result: string) =>
    channelCase(db)
      .split('\n')
      .find(line => line.trimEnd().endsWith(`then ${result}`));
  const isSocial = (referrer_domain: string) =>
    isMatch(rule("concat(prefix, 'Social')"), { referrer_domain });
  const isShopping = (referrer_domain: string) =>
    isMatch(rule("concat(prefix, 'Shopping')"), { referrer_domain });
  const isSearch = (referrer_domain: string) =>
    isMatch(rule("concat(prefix, 'Search')"), { referrer_domain });
  const isPaid = (url_query: string) => isMatch(rule("'paidAds'"), { url_query });

  test.each(['microsoft.com', 'netflix.com', 'dropbox.com', 'target.com', 'walmart.com'])(
    '%s is not a social domain',
    host => expect(isSocial(host)).toBe(false),
  );

  test.each(['t.co', 'x.com', 'mobile.twitter.com', 'l.instagram.com', 'pinterest.co.uk'])(
    '%s is a social domain',
    host => expect(isSocial(host)).toBe(true),
  );

  test('subdomains, country domains and app referrers match', () => {
    expect(isShopping('target.com')).toBe(true);
    expect(isShopping('ebay.com.au')).toBe(true);
    expect(isSearch('google.co.uk')).toBe(true);
    expect(isSearch('com.google.android.googlequicksearchbox')).toBe(true);
    expect(isSearch('notgoogle.com')).toBe(false);
  });

  test.each(['aid=1', 'a=1&aid=1', 'gclid=1', 'gbraid=1', 'a=1&wbraid=1', 'a=1&amp;gclid=1'])(
    '%s is an ad click',
    query => expect(isPaid(query)).toBe(true),
  );

  test.each(['raid=5', 'a=1&paid=1'])('%s is not an ad click', query =>
    expect(isPaid(query)).toBe(false),
  );

  test('grouped referrers use the same domain rule', () => {
    const sql =
      db === 'postgres'
        ? toPostgresGroupedReferrer(GROUPED_DOMAINS)
        : toClickHouseGroupedReferrer(GROUPED_DOMAINS);
    const group = (referrer_domain: string) =>
      sql
        .split(/\s+WHEN /)
        .find(line => isMatch(line, { referrer_domain }))
        ?.match(/THEN '(.*?)'/)[1];

    expect(group('l.instagram.com')).toBe('instagram.com');
    expect(group('x.com')).toBe('twitter.com');
    expect(group('netflix.com')).toBeUndefined();
    expect(group('microsoft.com')).toBeUndefined();
  });
});
