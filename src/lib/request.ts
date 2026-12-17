import { startOfMonth, subMonths } from 'date-fns';
import { z } from 'zod';
import { checkAuth } from '@/lib/auth';
import { DEFAULT_PAGE_SIZE, FILTER_COLUMNS, OPERATORS } from '@/lib/constants';
import {
  getAllowedUnits,
  getMinimumUnit,
  getPeriodDateRange,
  maxDate,
  parseDateRange,
} from '@/lib/date';
import { fetchAccount, fetchWebsite } from '@/lib/load';
import {
  filtersArrayToObject,
  getFreeFilterKey,
  parseSessionPropertyFilters,
  parseUniversalEventPropertyFilters,
} from '@/lib/params';
import { badRequest, forbidden, notFound, unauthorized } from '@/lib/response';
import { allowShareFilter, excludeShareFilterParam } from '@/lib/share';
import type { QueryFilters } from '@/lib/types';
import { canViewSharedWebsiteFilters } from '@/permissions/share';
import { getWebsiteSegment } from '@/queries/prisma';

export class SegmentNotFoundError extends Error {
  status = 404;
  code: string;

  constructor(public type: 'segment' | 'cohort') {
    super(type === 'segment' ? 'Segment not found' : 'Cohort not found');
    this.name = 'SegmentNotFoundError';
    this.code = type === 'segment' ? 'segment-not-found' : 'cohort-not-found';
  }
}

async function getSegmentParameters(
  websiteId: string,
  segmentId: string,
  type: 'segment' | 'cohort',
) {
  // The lookup is scoped to the website, so an ID from another website is not found here.
  const segment = await getWebsiteSegment(websiteId, segmentId);

  if (!segment) {
    throw new SegmentNotFoundError(type);
  }

  return (segment.parameters ?? {}) as Record<string, any>;
}

function getRoutePathname(pathname: string) {
  let path = pathname;
  const basePath = process.env.basePath || process.env.BASE_PATH || '';
  const normalizedBasePath = basePath ? `/${basePath.replace(/^\/+|\/+$/g, '')}` : '';

  // request.url keeps BASE_PATH, the team workspace prefix, and a relative API_URL prefix,
  // even though rewrites send those requests to the API routes below.
  if (normalizedBasePath && path.startsWith(`${normalizedBasePath}/`)) {
    path = path.slice(normalizedBasePath.length);
  }

  path = path.replace(/^\/teams\/[^/]+(?=\/)/, '');

  const apiUrl = process.env.API_URL || '';

  if (apiUrl && !/^https?:\/\//i.test(apiUrl)) {
    const prefix = `/${apiUrl.replace(/^\/+|\/+$/g, '')}`;

    if (prefix !== '/' && prefix !== '/api' && path.startsWith(`${prefix}/`)) {
      path = `/api${path.slice(prefix.length)}`;
    }
  }

  return path;
}

function getSegmentFilterRequest(url: URL, query: Record<string, any>, body: any) {
  const pathname = getRoutePathname(url.pathname);
  const websiteMatch = pathname.match(/^\/api\/(?:websites|realtime)\/([^/]+)(?:\/|$)/);

  if (websiteMatch) {
    return {
      websiteId: decodeURIComponent(websiteMatch[1]),
      filters: query,
    };
  }

  // Compat report routes carry the website and its filters in the request body. Clients call
  // them through the /api/reports rewrite, while the route itself lives under /compat.
  if (
    (pathname.startsWith('/api/reports/') || pathname.startsWith('/compat/api/reports/')) &&
    body?.websiteId &&
    body?.filters
  ) {
    return { websiteId: body.websiteId, filters: body.filters };
  }

  return null;
}

async function getSegmentFilterError(url: URL, query: Record<string, any>, body: any, auth: any) {
  const request = getSegmentFilterRequest(url, query, body);
  const segmentId = request?.filters?.segment;
  const cohortId = request?.filters?.cohort;

  if (!request || (!segmentId && !cohortId)) {
    return undefined;
  }

  // Match the segment endpoint's permission check so this does not reveal whether a segment
  // exists to a caller who cannot view the website's filters. The route still returns its
  // usual unauthorized response for that caller.
  if (!(await canViewSharedWebsiteFilters(auth, request.websiteId))) {
    return undefined;
  }

  try {
    if (segmentId) {
      await getSegmentParameters(request.websiteId, segmentId, 'segment');
    }
    if (cohortId) {
      await getSegmentParameters(request.websiteId, cohortId, 'cohort');
    }
  } catch (error) {
    if (error instanceof SegmentNotFoundError) {
      return () => notFound({ message: error.message, code: error.code });
    }
    throw error;
  }

  return undefined;
}

export async function parseRequest(
  request: Request,
  schema?: any,
  options?: { skipAuth?: boolean; allowTwoFactorSetup?: boolean; keepParams?: string[] },
): Promise<any> {
  const url = new URL(request.url);
  let query = Object.fromEntries(url.searchParams);
  let body = await getJsonBody(request);
  let error: () => undefined | undefined | Response;
  let auth = null;

  if (schema) {
    const isGet = request.method === 'GET';
    const rawQuery = query;
    const result = schema.safeParse(isGet ? query : body);

    if (!result.success) {
      error = () => badRequest(z.treeifyError(result.error));
    } else if (isGet) {
      query = result.data;

      // Re-add dynamic params stripped by Zod schema: suffixed filter params (browser1, os2)
      for (const key of Object.keys(rawQuery)) {
        if (
          (/\d+$/.test(key) || /^pf_/.test(key) || /^epf\d+$/.test(key) || /^spf\d+$/.test(key)) &&
          !(key in query)
        ) {
          query[key] = rawQuery[key];
        }
      }
    } else {
      body = result.data;
    }
  }

  if (!options?.skipAuth && !error) {
    auth = await checkAuth(request);

    if (!auth) {
      error = () => unauthorized();
    } else if (auth.twoFactorSetupPending && !options?.allowTwoFactorSetup) {
      // Users who must enroll in 2FA can only reach the routes needed to complete setup.
      error = () =>
        forbidden({
          code: 'two-factor-error-setup-required',
          message: 'Two-factor authentication setup is required',
        });
    }

    if (auth?.shareToken && !allowShareFilter(auth.shareToken.parameters)) {
      removeFilterParams(query, options?.keepParams);
      removeFilterParams(body?.filters);
    }

    if (!error && auth) {
      error = await getSegmentFilterError(url, query, body, auth);
    }
  }

  return { url, query, body, auth, error };
}

// Applies a share's disabled Filters setting to the request. Routes list in keepParams the
// params they need for something other than filtering, such as the events page's view tabs.
function removeFilterParams(params?: Record<string, any>, keepParams: string[] = []) {
  for (const key of Object.keys(params ?? {})) {
    if (excludeShareFilterParam(key) && !keepParams.includes(key)) {
      delete params[key];
    }
  }
}

export async function getJsonBody(request: Request) {
  try {
    return await request.clone().json();
  } catch {
    return undefined;
  }
}

export function getRequestDateRange(query: Record<string, string>) {
  const { startAt, endAt, unit, timezone } = query;

  const startDate = new Date(+startAt);
  const endDate = new Date(+endAt);

  return {
    startDate,
    endDate,
    timezone,
    unit: getAllowedUnits(startDate, endDate).includes(unit)
      ? unit
      : getMinimumUnit(startDate, endDate),
  };
}

export function resolvePeriodDateRange(params: Record<string, any>, now = new Date()) {
  if (!params.period) {
    return params;
  }

  const { startDate, endDate } = getPeriodDateRange(params.period, params.timezone || 'UTC', now);

  return {
    ...params,
    startAt: +startDate,
    endAt: +endDate,
    timezone: params.timezone || 'UTC',
  };
}

export function getRequestFilters(query: Record<string, any>) {
  const result: Record<string, any> = {};

  for (const key of Object.keys(query)) {
    const baseName = key.replace(/\d+$/, '');
    if (baseName in FILTER_COLUMNS) {
      result[key] = query[key];
    }
  }

  return result;
}

export async function setWebsiteDate(websiteId: string, data: Record<string, any>) {
  const website = await fetchWebsite(websiteId);
  const cloudMode = !!process.env.CLOUD_MODE;

  if (cloudMode && website && !website.teamId) {
    const account = await fetchAccount(website.userId);

    if (!account?.hasSubscription) {
      data.startDate = maxDate(data.startDate, startOfMonth(subMonths(new Date(), 6)));
    }
  }

  if (website?.resetAt) {
    const resetAt = new Date(website.resetAt);
    data.startDate = maxDate(data.startDate, resetAt);

    // ClickHouse's hourly rollup stamps rows at the start of the hour, and the reset hour also
    // holds the events from before the reset. A range starting mid-hour at the reset would drop
    // that whole hour, so read raw events for the first day. After that the missing hour is a small
    // share of the range and the rollup is used again.
    if (
      +data.startDate === +resetAt &&
      +resetAt % (60 * 60 * 1000) !== 0 &&
      Date.now() - +resetAt < 24 * 60 * 60 * 1000
    ) {
      data.skipHourlyRollup = true;
    }
  }

  return data;
}

export async function getQueryFilters(
  params: Record<string, any>,
  websiteId?: string,
): Promise<QueryFilters> {
  const resolvedParams = resolvePeriodDateRange(params);
  const dateRange = getRequestDateRange(resolvedParams);
  const filters = getRequestFilters(resolvedParams);
  const eventPropertyFilters = parseUniversalEventPropertyFilters(resolvedParams);
  const sessionPropertyFilters = parseSessionPropertyFilters(resolvedParams);

  const segmentKeys: string[] = [];
  let segmentMatch: QueryFilters['segmentMatch'];

  if (websiteId) {
    await setWebsiteDate(websiteId, dateRange);

    if (resolvedParams.segment) {
      const segmentParams = await getSegmentParameters(
        websiteId,
        resolvedParams.segment,
        'segment',
      );

      // Stored filter names are free-form, so keep only real filter columns. Otherwise a filter
      // named e.g. "timezone" would replace the validated request value on its way into SQL.
      const segmentFilters = getRequestFilters(filtersArrayToObject(segmentParams.filters));

      // A segment can filter on the same field as the request, so give it the next free key.
      for (const [name, value] of Object.entries(segmentFilters)) {
        const key = getFreeFilterKey(filters, name);

        filters[key] = value;
        segmentKeys.push(key);
      }

      segmentMatch = segmentParams.match;
      sessionPropertyFilters.push(...(segmentParams.sessionPropertyFilters ?? []));
    }

    if (resolvedParams.cohort) {
      const cohortParams = await getSegmentParameters(websiteId, resolvedParams.cohort, 'cohort');

      if (!['path', 'event'].includes(cohortParams.action?.type)) {
        throw new Error('This cohort uses a retired action and must be updated.');
      }

      const { startDate, endDate } = parseDateRange(cohortParams.dateRange);

      const cohortFilters = (cohortParams.filters ?? []).map(({ name, ...props }) => ({
        ...props,
        name: `cohort_${name}`,
      }));

      cohortFilters.push({
        name: `cohort_${cohortParams.action.type}`,
        operator: OPERATORS.equals,
        value: [cohortParams.action.value],
      });

      Object.assign(filters, {
        ...filtersArrayToObject(cohortFilters),
        cohort_startDate: startDate,
        cohort_endDate: endDate,
        ...(cohortParams.match && {
          cohort_match: cohortParams.match,
          cohort_actionName: `cohort_${cohortParams.action.type}`,
        }),
      });
    }

    if (resolvedParams.excludeBounce) {
      Object.assign(filters, { excludeBounce: true });
    }
  }

  return {
    ...dateRange,
    ...filters,
    match: resolvedParams?.match,
    segmentKeys,
    segmentMatch,
    minDuration: resolvedParams?.minDuration,
    eventPropertyFilters,
    sessionPropertyFilters,
    page: resolvedParams?.page,
    pageSize: resolvedParams?.pageSize ? resolvedParams?.pageSize || DEFAULT_PAGE_SIZE : undefined,
    orderBy: resolvedParams?.orderBy,
    sortDescending: resolvedParams?.sortDescending,
    search: resolvedParams?.search,
    compare: resolvedParams?.compare,
    maxResults: resolvedParams?.maxResults,
  };
}
