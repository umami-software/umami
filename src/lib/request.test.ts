import { beforeEach, expect, test, vi } from 'vitest';
import { funnelQuerySchema } from '@/lib/analytics-schema';
import { checkAuth } from '@/lib/auth';
import { fetchWebsite } from '@/lib/load';
import { getWebsiteSegment } from '@/queries/prisma';
import { ENTITY_TYPE } from './constants';
import { getQueryFilters, parseRequest, resolvePeriodDateRange } from './request';
import { withDateRange } from './schema';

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

const checkAuthMock = vi.mocked(checkAuth);
const fetchWebsiteMock = vi.mocked(fetchWebsite);
const getWebsiteSegmentMock = vi.mocked(getWebsiteSegment);

beforeEach(() => {
  checkAuthMock.mockReset();
  fetchWebsiteMock.mockReset();
  getWebsiteSegmentMock.mockReset();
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

// Runs a query string through the schema the analytics routes use, then builds the filters.
async function requestDateRange(search: string) {
  checkAuthMock.mockResolvedValue({ user: { id: 'user-1' } } as any);

  const { query, error } = await parseRequest(
    new Request(`http://localhost/api/websites/website-1/stats?${search}`),
    withDateRange(),
  );

  if (error) {
    return { status: error().status };
  }

  const { startDate, endDate, unit } = await getQueryFilters(query, 'website-1');

  return { startDate: +startDate, endDate: +endDate, unit };
}

// 1788220800000 is 2026-09-01T00:00:00Z and 1788307200000 is 24 hours later.
test.each([
  ['date-times', 'startDate=2026-09-01T00:00:00.000Z&endDate=2026-09-02T00:00:00.000Z'],
  [
    'date-times with an offset',
    'startDate=2026-08-31T20:00:00-04:00&endDate=2026-09-02T02:00%2B02:00',
  ],
  ['dates, read as midnight UTC', 'startDate=2026-09-01&endDate=2026-09-02'],
  [
    'a timezone, which does not move the range',
    'startDate=2026-09-01&endDate=2026-09-02&timezone=Asia/Tokyo',
  ],
  ['an unpaired startAt, which is ignored', 'startAt=1&startDate=2026-09-01&endDate=2026-09-02'],
])('reads startDate/endDate from the request: %s', async (_name, search) => {
  expect(await requestDateRange(search)).toEqual({
    startDate: 1788220800000,
    endDate: 1788307200000,
    unit: 'hour',
  });
});

test('picks the unit from a startDate/endDate range', async () => {
  // 92 days: hours are not allowed, days are the smallest unit.
  const search = 'startDate=2026-06-01&endDate=2026-09-01';

  expect((await requestDateRange(search)).unit).toBe('day');
  expect((await requestDateRange(`${search}&unit=hour`)).unit).toBe('day');
  expect((await requestDateRange(`${search}&unit=month`)).unit).toBe('month');
});

test('clamps a startDate/endDate range to the website reset date', async () => {
  fetchWebsiteMock.mockResolvedValue({
    id: 'website-1',
    resetAt: new Date('2026-09-01T06:00:00.000Z'),
  } as any);

  expect(await requestDateRange('startDate=2026-09-01&endDate=2026-09-02')).toMatchObject({
    startDate: 1788220800000 + 6 * 60 * 60 * 1000,
    endDate: 1788307200000,
  });
});

test('uses startAt/endAt when both forms are sent', async () => {
  expect(
    await requestDateRange(
      'startAt=1788220800000&endAt=1788307200000&startDate=2020-01-01&endDate=2020-01-02',
    ),
  ).toEqual({ startDate: 1788220800000, endDate: 1788307200000, unit: 'hour' });
  expect(await requestDateRange('startAt=0&endAt=60000')).toEqual({
    startDate: 0,
    endDate: 60000,
    unit: 'minute',
  });
});

test.each([
  'startDate=2026-09-01',
  'endDate=2026-09-02',
  'startAt=1788220800000&endDate=2026-09-02',
  'startDate=yesterday&endDate=2026-09-02',
  'startDate=2026-09-01&endDate=2026-13-45',
  'startDate=2026-09-01&endDate=2026-09-02&period=7day',
])('rejects an incomplete, invalid or ambiguous range with a 400: %s', async search => {
  expect(await requestDateRange(search)).toEqual({ status: 400 });
});

// List routes such as /api/boards have no date range.
test('builds filters for a request without a date range', async () => {
  const filters = await getQueryFilters({ search: 'docs' });

  expect(filters.search).toBe('docs');
  expect(+filters.startDate).toBeNaN();
  expect(+filters.endDate).toBeNaN();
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
