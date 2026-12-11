import { z } from 'zod';
import { dateRangeInput, parseDateRange, timezone, toIso } from '../lib/dates';
import { filtersSchema, toFilterParams } from '../lib/filters';
import {
  clamp,
  DEFAULT_METRIC_LIMIT,
  DEFAULT_PAGE_SIZE,
  MAX_METRIC_LIMIT,
  MAX_PAGE_SIZE,
  pageInfo,
} from '../lib/limits';
import { defineTool } from '../lib/tool';

const linkFiltersSchema = filtersSchema
  .pick({
    referrer: true,
    browser: true,
    os: true,
    device: true,
    country: true,
    region: true,
    city: true,
    match: true,
  })
  .describe('Optional filters on the clicks. Only include keys you want to filter on.');

const LINK_METRIC_TYPES = [
  'referrer',
  'channel',
  'country',
  'region',
  'city',
  'browser',
  'os',
  'device',
] as const;

interface LinkRow {
  id: string;
  name: string;
  url: string;
  slug: string;
  teamId?: string | null;
  createdAt?: string | null;
}

interface StatsRow {
  pageviews?: number;
  visitors?: number;
  visits?: number;
}

interface MetricRow {
  x: string | null;
  y: number;
  country?: string | null;
}

function formatLink(link: LinkRow) {
  return {
    id: link.id,
    name: link.name,
    url: link.url,
    slug: link.slug,
    teamId: link.teamId ?? null,
    createdAt: toIso(link.createdAt),
  };
}

function summarize(row: StatsRow | undefined) {
  return {
    clicks: Number(row?.pageviews ?? 0),
    visitors: Number(row?.visitors ?? 0),
    visits: Number(row?.visits ?? 0),
  };
}

const linkId = z.string().uuid().describe('Link ID from list_links.');

export const listLinks = defineTool({
  name: 'list_links',
  title: 'List links',
  description:
    'Lists the tracked short links the authenticated user can access: each link ID, name, destination URL and ' +
    "slug. Pass a teamId (from list_websites) to list that team's links instead of your own. Call this first to " +
    'find the linkId required by the other link tools. Results are paginated.',
  inputSchema: z.object({
    teamId: z
      .string()
      .uuid()
      .optional()
      .describe('List the links of this team instead of your own.'),
    search: z.string().optional().describe('Filter links by name, URL or slug.'),
    page: z.number().int().positive().optional().describe('Page number, starting at 1.'),
    pageSize: z
      .number()
      .int()
      .positive()
      .max(MAX_PAGE_SIZE)
      .optional()
      .describe(`Results per page (default ${DEFAULT_PAGE_SIZE}, max ${MAX_PAGE_SIZE}).`),
  }),
  async handler(input, { client }) {
    const params = {
      search: input.search,
      page: input.page ?? 1,
      pageSize: clamp(input.pageSize, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE),
    };
    const result = input.teamId
      ? await client.getTeamLinks({ teamId: input.teamId, ...params })
      : await client.getLinks(params);

    return {
      links: (result.data as LinkRow[]).map(formatLink),
      ...pageInfo(result),
    };
  },
});

export const getLink = defineTool({
  name: 'get_link',
  title: 'Get link',
  description:
    'Returns one tracked short link: its name, destination URL, slug, team and creation date. ' +
    'Requires a linkId from list_links.',
  inputSchema: z.object({ linkId }),
  async handler(input, { client }) {
    const link = (await client.getLink({ linkId: input.linkId })) as LinkRow;

    return { link: formatLink(link) };
  },
});

export const getLinkStats = defineTool({
  name: 'get_link_stats',
  title: 'Get link stats',
  description:
    'Returns click totals for a tracked short link over a time range: clicks, unique visitors and visits, with ' +
    'the same totals for the previous period of equal length (or the same period last year) to compare. ' +
    'Use this for questions like "how many clicks did the launch link get last week?". ' +
    'Requires a linkId from list_links.',
  inputSchema: z.object({
    linkId,
    ...dateRangeInput,
    timezone: timezone.optional(),
    compare: z
      .enum(['prev', 'yoy'])
      .optional()
      .describe(
        'Comparison period: "prev" (previous period, default) or "yoy" (same period last year).',
      ),
    filters: linkFiltersSchema.optional(),
  }),
  async handler(input, { client }) {
    const range = parseDateRange(input);
    // Clicks are stored with the link ID as the website ID.
    const result = (await client.getWebsiteStats({
      websiteId: input.linkId,
      startAt: range.startAt,
      endAt: range.endAt,
      timezone: input.timezone,
      compare: input.compare,
      ...toFilterParams(input.filters),
    })) as StatsRow & { comparison?: StatsRow };

    return {
      linkId: input.linkId,
      range: {
        startAt: new Date(range.startAt).toISOString(),
        endAt: new Date(range.endAt).toISOString(),
      },
      current: summarize(result),
      previous: summarize(result?.comparison),
      compare: input.compare ?? 'prev',
    };
  },
});

export const getLinkMetrics = defineTool({
  name: 'get_link_metrics',
  title: 'Get ranked link metrics',
  description:
    'Returns a ranked breakdown of the clicks on a tracked short link for one dimension during a time range, counted ' +
    'in unique visitors: where clicks came from (referrer, channel), where the visitors were (country, region, ' +
    'city) and what they used (browser, os, device). Requires a linkId from list_links.',
  inputSchema: z.object({
    linkId,
    ...dateRangeInput,
    type: z.enum(LINK_METRIC_TYPES).describe('Dimension to rank.'),
    limit: z
      .number()
      .int()
      .positive()
      .max(MAX_METRIC_LIMIT)
      .optional()
      .describe(
        `Maximum rows to return (default ${DEFAULT_METRIC_LIMIT}, max ${MAX_METRIC_LIMIT}).`,
      ),
    offset: z.number().int().nonnegative().optional().describe('Rows to skip, for paging.'),
    timezone: timezone.optional(),
    filters: linkFiltersSchema.optional(),
  }),
  async handler(input, { client }) {
    const range = parseDateRange(input);
    const limit = clamp(input.limit, DEFAULT_METRIC_LIMIT, MAX_METRIC_LIMIT);
    const rows = (await client.getWebsiteMetrics({
      websiteId: input.linkId,
      startAt: range.startAt,
      endAt: range.endAt,
      type: input.type,
      limit,
      offset: input.offset,
      timezone: input.timezone,
      ...toFilterParams(input.filters),
    })) as MetricRow[];
    const offset = input.offset ?? 0;
    let data = Array.isArray(rows) ? rows : [];

    // The channel breakdown ignores limit and offset, so page it here.
    if (input.type === 'channel') {
      data = data.slice(offset, offset + limit);
    }

    return {
      linkId: input.linkId,
      type: input.type,
      measure: 'visitors',
      range: {
        startAt: new Date(range.startAt).toISOString(),
        endAt: new Date(range.endAt).toISOString(),
      },
      limit,
      offset,
      data: data.map(row => ({
        name: row.x ?? '(none)',
        value: Number(row.y ?? 0),
        ...(row.country !== undefined && { country: row.country }),
      })),
    };
  },
});
