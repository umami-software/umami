import { beforeEach, describe, expect, test, vi } from 'vitest';
import {
  EMAIL_DOMAINS,
  LLM_DOMAINS,
  PAID_AD_PARAMS,
  SEARCH_DOMAINS,
  SHOPPING_DOMAINS,
  SOCIAL_DOMAINS,
  VIDEO_DOMAINS,
} from '@/lib/constants';
import { getChannelExpandedMetrics } from './getChannelExpandedMetrics';

const {
  state,
  prismaRawQuery,
  prismaParseFilters,
  getTimestampDiffSQL,
  clickhouseRawQuery,
  clickhouseParseFilters,
} = vi.hoisted(() => ({
  state: { mode: 'prisma' as 'prisma' | 'clickhouse' },
  prismaRawQuery: vi.fn(),
  prismaParseFilters: vi.fn(),
  getTimestampDiffSQL: vi.fn(),
  clickhouseRawQuery: vi.fn(),
  clickhouseParseFilters: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  CLICKHOUSE: 'clickhouse',
  PRISMA: 'prisma',
  runQuery: vi.fn((queries: Record<string, () => unknown>) => queries[state.mode]()),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    rawQuery: prismaRawQuery,
    parseFilters: prismaParseFilters,
    getTimestampDiffSQL,
  },
}));

vi.mock('@/lib/clickhouse', () => ({
  default: {
    rawQuery: clickhouseRawQuery,
    parseFilters: clickhouseParseFilters,
  },
}));

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: 'and website_event.utm_source = {{utmSource}}',
  joinSessionQuery: 'join session on session.session_id = website_event.session_id',
  cohortQuery: 'join cohort on cohort.session_id = website_event.session_id',
  excludeBounceQuery: 'and website_event.visit_id in (select visit_id from bounces)',
  dateQuery: 'and created_at between {{startDate}} and {{endDate}}',
};

beforeEach(() => {
  state.mode = 'prisma';
  prismaRawQuery.mockReset();
  prismaParseFilters.mockReset();
  getTimestampDiffSQL.mockReset();
  clickhouseRawQuery.mockReset();
  clickhouseParseFilters.mockReset();

  prismaParseFilters.mockReturnValue(parseFiltersResult);
  clickhouseParseFilters.mockReturnValue(parseFiltersResult);
  getTimestampDiffSQL.mockReturnValue('ts_diff(min_time, max_time)');
  prismaRawQuery.mockResolvedValue([]);
  clickhouseRawQuery.mockResolvedValue([]);
});

// Domain rules match whole labels, so the pattern is padded with dots.
const padDomain = (val: string) => `.${val}${val.endsWith('.') ? '' : '.'}`;

describe('getChannelExpandedMetrics postgres branch', () => {
  test('builds the expanded aggregation query with parseFilters fragments', async () => {
    await getChannelExpandedMetrics('website-1', {});

    expect(prismaRawQuery).toHaveBeenCalledTimes(1);
    const [query, params, tag] = prismaRawQuery.mock.calls[0];

    // Visit measures include custom events before ranking views for attribution.
    expect(query.match(/from website_event\b/g)).toHaveLength(1);
    expect(query).toContain('and website_event.event_type != 5');
    expect(query).toContain('max(case when event_type = 2 then 1 else 0 end) over visit');
    expect(query).toContain('where event_type != 2');
    expect(query).toContain('where entry_rank = 1');
    expect(query).toContain('count(*) filter (where view_count = 1 and custom_events = 0)');
    expect(getTimestampDiffSQL).toHaveBeenCalledWith('first_time', 'last_time');
    expect(query).toContain(parseFiltersResult.filterQuery);
    expect(query).toContain(parseFiltersResult.cohortQuery);
    expect(query).toContain(parseFiltersResult.excludeBounceQuery);
    expect(query).toContain(parseFiltersResult.joinSessionQuery);
    expect(params).toBe(parseFiltersResult.queryParams);
    expect(tag).toBe('getChannelExpandedMetrics');
  });

  test('toPostgresPositionClause renders one ilike per array entry', async () => {
    await getChannelExpandedMetrics('website-1', {});
    const [query] = prismaRawQuery.mock.calls[0];

    // LIKE wildcards/backslashes are escaped so values match literally (e.g. the
    // underscores in PAID_AD_PARAMS like `ad_id=` become `ad\_id=`).
    const escapeLike = (val: string) =>
      val.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_').replace(/'/g, "''");

    for (const val of PAID_AD_PARAMS) {
      expect(query).toContain(`concat('&', url_query) ilike '%${escapeLike(val)}%'`);
    }
    for (const val of LLM_DOMAINS) {
      expect(query).toContain(`referrer_domain ilike '%${escapeLike(val)}%'`);
    }
    for (const domainList of [
      SEARCH_DOMAINS,
      SOCIAL_DOMAINS,
      EMAIL_DOMAINS,
      SHOPPING_DOMAINS,
      VIDEO_DOMAINS,
    ]) {
      for (const val of domainList) {
        expect(query).toContain(
          `concat('.', referrer_domain, '.') ilike '%${escapeLike(padDomain(val))}%'`,
        );
      }
    }
  });

  test('returns the query rows unchanged without a spurious y column', async () => {
    const rows = [
      { name: 'direct', pageviews: 10, visitors: 4, visits: 5, bounces: 1, totaltime: 100 },
    ];
    prismaRawQuery.mockResolvedValue(rows);

    const result = await getChannelExpandedMetrics('website-1', {});

    expect(result).toEqual(rows);
    expect(result[0]).not.toHaveProperty('y');
  });
});

describe('getChannelExpandedMetrics clickhouse branch', () => {
  beforeEach(() => {
    state.mode = 'clickhouse';
  });

  test('builds the multiSearchAny aggregation query', async () => {
    await getChannelExpandedMetrics('website-1', {});

    expect(clickhouseRawQuery).toHaveBeenCalledTimes(1);
    expect(prismaRawQuery).not.toHaveBeenCalled();
    const [query, params, tag] = clickhouseRawQuery.mock.calls[0];

    expect(query).toContain('uniq(session_id) as "visitors"');
    expect(query).toContain('uniq(visit_id) as "visits"');
    expect(query).toContain('countIf(view_count = 1 and custom_events = 0) as "bounces"');
    expect(query).not.toContain('left join (');
    expect(query).toContain('and event_type != 5');
    expect(query).toContain('having view_count > 0');
    // Channel attribution still ignores custom events.
    expect(query).toContain(
      "argMinIf(channel, tuple(case when channel != '' then 0 else 1 end, created_at, toString(event_id)), event_type != 2)",
    );
    expect(query).toContain('sum(last_time - first_time) as "totaltime"');
    expect(query).toContain('where website_id = {websiteId:UUID}');
    expect(query).toContain(parseFiltersResult.dateQuery);
    expect(query).toContain(parseFiltersResult.filterQuery);
    expect(query).toContain(parseFiltersResult.cohortQuery);
    expect(query).toContain(parseFiltersResult.excludeBounceQuery);
    expect(params).toBe(parseFiltersResult.queryParams);
    expect(tag).toBe('getChannelExpandedMetrics');
    // clickhouse expanded query does not use getTimestampDiffSQL or joinSessionQuery
    expect(getTimestampDiffSQL).not.toHaveBeenCalled();
    expect(query).not.toContain(parseFiltersResult.joinSessionQuery);
  });

  test('toClickHouseStringArray quotes and comma-joins each entry', async () => {
    await getChannelExpandedMetrics('website-1', {});
    const [query] = clickhouseRawQuery.mock.calls[0];

    expect(query).toContain(
      `multiSearchAny(lower(concat('&', url_query)), [${PAID_AD_PARAMS.map(v => `'${v}'`).join(', ')}])`,
    );
    expect(query).toContain(
      `multiSearchAny(lower(concat('.', referrer_domain, '.')), [${SOCIAL_DOMAINS.map(v => `'${padDomain(v)}'`).join(', ')}])`,
    );
  });
});
