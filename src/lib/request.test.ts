import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { funnelQuerySchema } from '@/lib/analytics-schema';
import { checkAuth } from '@/lib/auth';
import { fetchWebsite } from '@/lib/load';
import { canViewSharedWebsiteFilters } from '@/permissions/share';
import { getWebsiteSegment } from '@/queries/prisma';
import { ENTITY_TYPE } from './constants';
import {
  getQueryFilters,
  parseRequest,
  resolvePeriodDateRange,
  SegmentNotFoundError,
} from './request';

vi.hoisted(() => {
  process.env.DATABASE_URL ??= 'postgresql://user:pass@localhost:5432/umami?schema=public';
  delete process.env.DATABASE_REPLICA_URL;
});

vi.mock('@/lib/auth', () => ({
  checkAuth: vi.fn(),
}));

vi.mock('@/lib/load', () => ({
  fetchAccount: vi.fn(),
  fetchWebsite: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  getWebsiteSegment: vi.fn(),
}));

vi.mock('@/permissions/share', () => ({
  canViewSharedWebsiteFilters: vi.fn(),
}));

const checkAuthMock = vi.mocked(checkAuth);
const fetchWebsiteMock = vi.mocked(fetchWebsite);
const getWebsiteSegmentMock = vi.mocked(getWebsiteSegment);
const canViewSharedWebsiteFiltersMock = vi.mocked(canViewSharedWebsiteFilters);

afterEach(() => {
  vi.unstubAllEnvs();
});

beforeEach(() => {
  checkAuthMock.mockReset();
  fetchWebsiteMock.mockReset();
  getWebsiteSegmentMock.mockReset().mockResolvedValue({ parameters: {} } as any);
  canViewSharedWebsiteFiltersMock.mockReset().mockResolvedValue(true);
  fetchWebsiteMock.mockResolvedValue({ id: 'website-1' } as any);
});

test('leaves explicit date parameters unchanged when period is omitted', () => {
  const params = { startAt: 100, endAt: 200, timezone: 'UTC' };

  expect(resolvePeriodDateRange(params)).toBe(params);
});

test('resolves a timezone-aware period into UTC timestamps', () => {
  const params = resolvePeriodDateRange(
    { period: 'today', timezone: 'America/Los_Angeles' },
    new Date('2026-07-24T12:00:00.000Z'),
  );

  expect(params).toMatchObject({
    startAt: +new Date('2026-07-24T07:00:00.000Z'),
    endAt: +new Date('2026-07-25T06:59:59.999Z'),
    timezone: 'America/Los_Angeles',
  });
});

test("combines a saved segment's session property filters with active filters", async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: {
      filters: [],
      sessionPropertyFilters: [{ propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' }],
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      segment: 'segment-1',
      spf0: '1.eq.country.US',
    },
    'website-1',
  );

  expect(filters.sessionPropertyFilters).toEqual([
    { propertyName: 'country', dataType: 1, operator: 'eq', value: 'US' },
    { propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' },
  ]);
  expect(filters.startDate).toEqual(new Date('2026-09-01T00:00:00.000Z'));
  expect(filters.endDate).toEqual(new Date('2026-09-02T00:00:00.000Z'));
});

// A segment narrows the data next to the active filters. It must not replace a filter on the same
// field or change how the active filters are joined (#4869).
test('keeps saved segment filters apart from active filters', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: {
      filters: [
        { name: 'path', operator: 'c', value: '/blog' },
        { name: 'path', operator: 'eq', value: '/docs' },
        { name: 'country', operator: 'eq', value: 'US' },
      ],
      match: 'any',
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      segment: 'segment-1',
      path: 'eq./blog/post-1',
      browser: 'eq.chrome',
    },
    'website-1',
  );

  expect(filters).toMatchObject({
    path: 'eq./blog/post-1',
    browser: 'eq.chrome',
    path1: 'c./blog',
    path2: 'eq./docs',
    country: 'eq.US',
    segmentKeys: ['path1', 'path2', 'country'],
    segmentMatch: 'any',
  });
  expect(filters.match).toBeUndefined();
});

// Segment filter names are stored as free-form strings. A stored filter named after a query
// option (e.g. timezone, which is interpolated into SQL) must not replace the validated value.
test('ignores saved segment filters that are not filter columns', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: {
      filters: [
        { name: 'timezone', operator: 'eq', value: "UTC'; select 1; --" },
        { name: 'unit', operator: 'eq', value: 'x' },
        { name: 'browser', operator: 'eq', value: 'chrome' },
      ],
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      timezone: 'America/New_York',
      unit: 'day',
      segment: 'segment-1',
    },
    'website-1',
  );

  expect(filters.timezone).toBe('America/New_York');
  expect(filters.unit).toBe('day');
  expect(filters.browser).toBe('eq.chrome');
});

// The API accepts segments and cohorts without `filters` (e.g. created through the API or by
// older versions), so applying one must not throw.
test('applies a saved segment that has no filters array', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: {
      sessionPropertyFilters: [{ propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' }],
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      segment: 'segment-1',
    },
    'website-1',
  );

  expect(filters.sessionPropertyFilters).toEqual([
    { propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' },
  ]);
});

test('applies a saved cohort that has no filters array', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: { dateRange: '30day', action: { type: 'path', value: '/signup' } },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      cohort: 'cohort-1',
    },
    'website-1',
  );

  expect(filters).toMatchObject({ cohort_path: 'eq./signup' });
  expect(filters).toHaveProperty('cohort_startDate');
});

test('rejects a saved cohort with an invalid date range', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: { dateRange: '-5day', action: { type: 'path', value: '/signup' } },
  } as any);

  await expect(
    getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
        cohort: 'cohort-1',
      },
      'website-1',
    ),
  ).rejects.toThrow('This cohort has an invalid date range and must be updated.');
});

test('reserves the cohort action key when another filter uses the same field', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: {
      dateRange: '30day',
      action: { type: 'path', value: '/signup' },
      filters: [{ name: 'path', operator: 'c', value: 'sign' }],
      match: 'any',
    },
  } as any);

  const filters = await getQueryFilters(
    { startAt: '1788220800000', endAt: '1788307200000', cohort: 'cohort-1' },
    'website-1',
  );

  expect(filters).toMatchObject({
    cohort_path: 'eq./signup',
    cohort_path1: 'c.sign',
    cohort_actionName: 'cohort_path',
  });
});

// The action is one event or path, so a comma in its name must not turn it into two (#4926).
test('keeps a comma in the action of a saved cohort', async () => {
  getWebsiteSegmentMock.mockResolvedValue({
    parameters: { dateRange: '30day', action: { type: 'event', value: 'Signup, Pro' } },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      cohort: 'cohort-1',
    },
    'website-1',
  );

  expect(filters).toMatchObject({ cohort_event: 'eq.Signup\\, Pro' });
});

// A bookmark or shared link can outlive the segment it points at. The API must say so with a
// 404 instead of returning unfiltered numbers that look filtered (#4929).
test('rejects a segment that no longer exists', async () => {
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  await expect(
    getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
        segment: 'deleted-segment',
        path: 'eq./blog',
      },
      'website-1',
    ),
  ).rejects.toMatchObject({
    name: 'SegmentNotFoundError',
    message: 'Segment not found',
    code: 'segment-not-found',
    status: 404,
    type: 'segment',
  });
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', 'deleted-segment');
});

test('rejects a cohort that no longer exists', async () => {
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  await expect(
    getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
        cohort: 'deleted-cohort',
        path: 'eq./blog',
      },
      'website-1',
    ),
  ).rejects.toBeInstanceOf(SegmentNotFoundError);
  await expect(
    getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
        cohort: 'deleted-cohort',
      },
      'website-1',
    ),
  ).rejects.toMatchObject({
    message: 'Cohort not found',
    code: 'cohort-not-found',
    status: 404,
    type: 'cohort',
  });
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', 'deleted-cohort');
});

test('parseRequest returns 404 for a missing segment', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request('http://localhost/api/websites/website-1/stats?segment=deleted-segment'),
  );
  const response = error();

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toEqual({
    error: { message: 'Segment not found', code: 'segment-not-found', status: 404 },
  });
  expect(canViewSharedWebsiteFiltersMock).toHaveBeenCalledWith(
    { user: { id: 'user-1' } },
    'website-1',
  );
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', 'deleted-segment');
});

test('parseRequest returns 404 for a missing cohort', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request('http://localhost/api/websites/website-1/stats?cohort=deleted-cohort'),
  );
  const response = error();

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toEqual({
    error: { message: 'Cohort not found', code: 'cohort-not-found', status: 404 },
  });
});

// getWebsiteSegment looks up by websiteId and segment id together, so a segment or cohort that
// belongs to another website must be treated exactly like a deleted one.
test.each([
  ['segment', 'segment-from-website-2', 'Segment not found'],
  ['cohort', 'cohort-from-website-2', 'Cohort not found'],
])('parseRequest returns 404 for a %s ID from another website', async (type, id, message) => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  const rows = {
    'segment-from-website-2': { id: 'segment-from-website-2', websiteId: 'website-2' },
    'cohort-from-website-2': { id: 'cohort-from-website-2', websiteId: 'website-2' },
  };
  getWebsiteSegmentMock.mockImplementation(async (websiteId: string, segmentId: string) => {
    const row = rows[segmentId];
    return row?.websiteId === websiteId ? (row as any) : null;
  });

  const { error } = await parseRequest(
    new Request(`http://localhost/api/websites/website-1/stats?${type}=${id}`),
  );
  const response = error();

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toMatchObject({ error: { message, status: 404 } });
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', id);
});

test('parseRequest returns 404 for a missing cohort in compat report filters', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request('http://localhost/api/reports/breakdown', {
      method: 'POST',
      body: JSON.stringify({
        websiteId: 'website-1',
        parameters: {},
        filters: { cohort: 'deleted-cohort' },
      }),
    }),
  );
  const response = error();

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toMatchObject({
    error: { message: 'Cohort not found', status: 404 },
  });
});

test('parseRequest returns 404 under BASE_PATH and a team workspace prefix', async () => {
  vi.stubEnv('basePath', '/umami');
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request(
      'http://localhost/umami/teams/team-1/api/websites/website-1/stats?segment=deleted-segment',
    ),
  );

  expect(error().status).toBe(404);
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', 'deleted-segment');
});

test('parseRequest returns 404 under a relative API_URL prefix', async () => {
  vi.stubEnv('API_URL', '/analytics');
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request('http://localhost/analytics/websites/website-1/stats?cohort=deleted-cohort'),
  );

  expect(error().status).toBe(404);
  expect(getWebsiteSegmentMock).toHaveBeenCalledWith('website-1', 'deleted-cohort');
});

test('parseRequest does not reveal a missing segment to a caller without filter access', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-2' } } as any);
  canViewSharedWebsiteFiltersMock.mockResolvedValue(false);
  getWebsiteSegmentMock.mockResolvedValue(null as any);

  const { error } = await parseRequest(
    new Request('http://localhost/api/websites/website-1/stats?segment=deleted-segment'),
  );

  // The route's own permission check returns unauthorized for this caller.
  expect(error).toBeUndefined();
  expect(getWebsiteSegmentMock).not.toHaveBeenCalled();
});

test('applies a segment with no stored parameters as an empty segment', async () => {
  getWebsiteSegmentMock.mockResolvedValue({ parameters: null } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      segment: 'segment-1',
      country: 'eq.US',
    },
    'website-1',
  );

  expect(filters).toMatchObject({ country: 'eq.US', segmentKeys: [] });
});

test('rejects a cohort with no stored parameters instead of returning unfiltered data', async () => {
  getWebsiteSegmentMock.mockResolvedValue({ parameters: null } as any);

  await expect(
    getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
        cohort: 'cohort-1',
      },
      'website-1',
    ),
  ).rejects.toThrow('This cohort uses a retired action and must be updated.');
});

test('parseRequest blocks a session pending required 2FA setup', async () => {
  // A password alone must not unlock the API for accounts that are required to use 2FA.
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' }, twoFactorSetupPending: true } as any);

  const { error } = await parseRequest(new Request('http://localhost/api/websites'));
  const response = error();

  expect(response.status).toBe(403);
  await expect(response.json()).resolves.toMatchObject({
    error: { code: 'two-factor-error-setup-required' },
  });
});

test('parseRequest lets a session pending required 2FA setup reach routes that opt in', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' }, twoFactorSetupPending: true } as any);

  const { auth, error } = await parseRequest(
    new Request('http://localhost/api/2fa/setup/initiate'),
    null,
    { allowTwoFactorSetup: true },
  );

  expect(error).toBeUndefined();
  expect(auth.user.id).toBe('user-1');
});

test('parseRequest does not block an account that still uses the default password', async () => {
  // The password prompt is UI only. Existing API and MCP integrations owned by the seeded admin
  // must keep working after an upgrade.
  checkAuthMock.mockResolvedValue({ user: { id: 'admin-1' }, passwordChangeRequired: true } as any);

  const { auth, error } = await parseRequest(new Request('http://localhost/api/websites'));

  expect(error).toBeUndefined();
  expect(auth.user.id).toBe('admin-1');
});

test('parseRequest allows ordinary sessions on every route', async () => {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' }, twoFactorSetupPending: false } as any);

  const { error } = await parseRequest(new Request('http://localhost/api/websites'));

  expect(error).toBeUndefined();
});

const FILTERED_QUERY = {
  startAt: '100',
  endAt: '200',
  type: 'path',
  search: 'pricing',
  eventType: '2',
  path: 'eq./pricing',
  country1: 'eq.FR',
  distinctId: 'eq.user-1',
  segment: 'segment-1',
  cohort: 'cohort-1',
  excludeBounce: 'true',
  match: 'any',
  epf0: '1.eq.plan.pro',
  spf0: '1.eq.plan.pro',
  pf_plan: '1.eq.pro',
};

function parseFilteredQuery(options?: { keepParams?: string[] }) {
  return parseRequest(
    new Request(`http://localhost/api/websites/1/stats?${new URLSearchParams(FILTERED_QUERY)}`),
    undefined,
    options,
  );
}

// Turning Filters off on a share has to hold for direct API calls too, not only hide the controls.
// What the share page itself still sends (dates, list search) must keep working.
test('parseRequest drops filter parameters when the share has filters turned off', async () => {
  checkAuthMock.mockResolvedValue({ shareToken: { parameters: { allowFilter: false } } } as any);

  const { query, error } = await parseFilteredQuery();

  expect(error).toBeUndefined();
  expect(query).toEqual({
    startAt: '100',
    endAt: '200',
    type: 'path',
    search: 'pricing',
  });
});

// The events and journeys tabs send eventType, and session activity sends distinctId to find the
// visitor's linked sessions. Those routes opt in, so the share page keeps working.
test('parseRequest keeps the filter parameters a route asks for', async () => {
  checkAuthMock.mockResolvedValue({ shareToken: { parameters: { allowFilter: false } } } as any);

  const { query } = await parseFilteredQuery({ keepParams: ['eventType'] });

  expect(query.eventType).toBe('2');
  expect(query).not.toHaveProperty('path');
  expect(query).not.toHaveProperty('distinctId');
});

// Otherwise signing in to any account would be enough to get around the share's setting.
test('parseRequest drops filter parameters for a signed-in user on such a share', async () => {
  checkAuthMock.mockResolvedValue({
    user: { id: 'user-1' },
    shareToken: { parameters: { allowFilter: false } },
  } as any);

  const { query } = await parseFilteredQuery();

  expect(query).not.toHaveProperty('path');
  expect(query).not.toHaveProperty('distinctId');
});

test('parseRequest drops filters sent in the body when the share has filters turned off', async () => {
  checkAuthMock.mockResolvedValue({ shareToken: { parameters: { allowFilter: false } } } as any);

  const { body } = await parseRequest(
    new Request('http://localhost/api/reports/goal', {
      method: 'POST',
      body: JSON.stringify({
        websiteId: 'website-1',
        parameters: { type: 'path', value: '/signup' },
        filters: { country: 'eq.FR', segment: 'segment-1' },
      }),
    }),
  );

  expect(body).toEqual({
    websiteId: 'website-1',
    parameters: { type: 'path', value: '/signup' },
    filters: {},
  });
});

test('parseRequest keeps filters for shares that allow them and for signed-in users', async () => {
  for (const auth of [
    { shareToken: { parameters: { allowFilter: true } } },
    { shareToken: { parameters: {} } },
    { user: { id: 'user-1' }, shareToken: null },
  ]) {
    checkAuthMock.mockResolvedValue(auth as any);

    expect((await parseFilteredQuery()).query).toEqual(FILTERED_QUERY);
  }
});

// Visitor counts reveal whether a guessed Distinct ID or session property exists, so a share that
// hides those values can't filter on them either. Other filters keep working.
test.each([
  ['a website share', { parameters: { overview: true, sessions: false } }],
  ['a board share', { shareType: ENTITY_TYPE.board, parameters: { sessions: true } }],
])('parseRequest drops visitor filters for %s without Sessions', async (_, shareToken) => {
  const visitorFilters = {
    distinctId: 're.^a',
    distinctId1: 'eq.user-1',
    spf0: '1.re.email.^a',
    spf12: '1.eq.plan.pro',
  };
  const otherFilters = { path: 'eq./pricing', epf0: '1.eq.plan.pro', segment: 'segment-1' };

  // Signing in to any account must not get around the share's sections.
  for (const auth of [{ shareToken }, { shareToken, user: { id: 'user-1' } }]) {
    checkAuthMock.mockResolvedValue(auth as any);

    const get = await parseRequest(
      new Request(
        `http://localhost/api/websites/1/stats?${new URLSearchParams({ ...otherFilters, ...visitorFilters })}`,
      ),
    );
    const post = await parseRequest(
      new Request('http://localhost/api/reports/goal', {
        method: 'POST',
        body: JSON.stringify({ filters: { ...otherFilters, ...visitorFilters } }),
      }),
    );

    expect(get.query).toEqual(otherFilters);
    expect(post.body.filters).toEqual(otherFilters);
  }
});

test('parseRequest drops visitor filters from funnel steps for a share without Sessions', async () => {
  checkAuthMock.mockResolvedValue({
    shareToken: { parameters: { funnels: true, sessions: false } },
  } as any);
  const country = { property: 'country', operator: 'eq', value: 'FR' };
  const visitor = { property: 'distinctId', operator: 'c', value: 'a' };
  const steps = [
    { type: 'path', value: '/', filters: [country, visitor] },
    // Without a source this is an event property that happens to be named distinctId.
    { type: 'event', value: 'signup', filters: [visitor, { ...visitor, source: 'field' }] },
  ];
  const allowed = [
    { type: 'path', value: '/', filters: [country] },
    { type: 'event', value: 'signup', filters: [visitor] },
  ];
  const query = new URLSearchParams({
    startAt: '100',
    endAt: '200',
    window: '60',
    steps: JSON.stringify(steps),
  });

  const get = await parseRequest(
    new Request(`http://localhost/api/websites/1/funnels/stats?${query}`),
    funnelQuerySchema,
  );
  const post = await parseRequest(
    new Request('http://localhost/api/reports/funnel', {
      method: 'POST',
      body: JSON.stringify({ parameters: { steps } }),
    }),
  );

  expect(get.error).toBeUndefined();
  expect(get.query.steps).toEqual(allowed);
  expect(post.body.parameters.steps).toEqual(allowed);
});

test('parseRequest keeps visitor filters for a share with Sessions', async () => {
  checkAuthMock.mockResolvedValue({
    shareToken: { parameters: { overview: true, sessions: true } },
  } as any);

  expect((await parseFilteredQuery()).query).toEqual(FILTERED_QUERY);
});

async function getFiltersAfterReset(resetAt: string, now: string) {
  fetchWebsiteMock.mockResolvedValue({ id: 'website-1', resetAt: new Date(resetAt) } as any);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));

  try {
    return await getQueryFilters(
      {
        startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
        endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      },
      'website-1',
    );
  } finally {
    vi.useRealTimers();
  }
}

// The reset hour's rollup row is stamped before the reset and also holds pre-reset events, so a
// range clamped to a mid-hour reset can't use the rollup without hiding that hour's new data.
test('skips the hourly rollup when the range is clamped to a mid-hour reset', async () => {
  const filters = await getFiltersAfterReset(
    '2026-09-01T14:23:00.000Z',
    '2026-09-01T15:30:00.000Z',
  );

  expect(filters.startDate).toEqual(new Date('2026-09-01T14:23:00.000Z'));
  expect(filters.skipHourlyRollup).toBe(true);
});

// Raw events cost more on long ranges. A day after the reset the missing hour is a small share
// of the data, so every range goes back to the rollup.
test('uses the hourly rollup again a day after a mid-hour reset', async () => {
  const filters = await getFiltersAfterReset(
    '2026-09-01T14:23:00.000Z',
    '2026-09-02T14:23:00.000Z',
  );

  expect(filters.startDate).toEqual(new Date('2026-09-01T14:23:00.000Z'));
  expect(filters.skipHourlyRollup).toBeUndefined();
});

test('keeps the hourly rollup when the reset is on the hour or before the range', async () => {
  for (const resetAt of ['2026-09-01T14:00:00.000Z', '2026-08-31T23:23:00.000Z']) {
    const filters = await getFiltersAfterReset(resetAt, '2026-09-01T15:30:00.000Z');

    expect(filters.skipHourlyRollup).toBeUndefined();
  }
});
