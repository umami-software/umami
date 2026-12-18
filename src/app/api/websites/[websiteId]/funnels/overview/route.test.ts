import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sectionAllowed: true,
  reports: [] as any[],
  getReports: vi.fn(),
  getFunnel: vi.fn(),
  getFunnelTimes: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: async () => state.sectionAllowed,
}));
vi.mock('@/queries/prisma', () => ({ getReports: state.getReports }));
vi.mock('@/queries/sql/funnels/getFunnel', () => ({
  getFunnel: state.getFunnel,
  getFunnelTimes: state.getFunnelTimes,
}));
vi.mock('@/lib/request', () => ({
  parseRequest: async (request: Request, schema: any) => {
    const result = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    return result.success
      ? { auth: {}, query: result.data }
      : { error: () => new Response(null, { status: 400 }) };
  },
  getQueryFilters: async () => ({ startDate: new Date(1500), endDate: new Date(2000) }),
}));

import { GET } from './route';

const context = { params: Promise.resolve({ websiteId: 'website' }) };
const request = (query = 'startAt=1000&endAt=2000') =>
  new Request(`https://example.org/api?${query}`);

const steps = [
  { type: 'path', value: '/' },
  { type: 'path', value: '/pricing' },
];

describe('GET funnels overview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.sectionAllowed = true;
    state.reports = [
      { id: 'a', websiteId: 'website', type: 'funnel', parameters: { window: 60, steps } },
      { id: 'broken', websiteId: 'website', type: 'funnel', parameters: { window: 60 } },
    ];
    state.getReports.mockImplementation(async () => ({
      data: state.reports,
      count: state.reports.length,
      page: 1,
      pageSize: 10,
    }));
    state.getFunnel.mockResolvedValue([{ visitors: 4 }, { visitors: 1 }]);
    state.getFunnelTimes.mockResolvedValue({ total: 30, steps: [null, 30] });
  });

  test('returns the page of funnels with each funnel’s stats and times', async () => {
    const response = await GET(request('startAt=1000&endAt=2000&page=2&search=sign'), context);
    const body = await response.json();

    expect(state.getReports.mock.calls[0][1]).toMatchObject({ page: 2, search: 'sign' });
    expect(body.count).toBe(2);
    expect(body.data.map(({ id, stats, times }: any) => [id, stats, times])).toEqual([
      ['a', [{ visitors: 4 }, { visitors: 1 }], { total: 30, steps: [null, 30] }],
      ['broken', null, null],
    ]);
  });

  // Only funnels whose parameters parse are measured, for the normalized dates.
  test('measures each funnel for the normalized dates', async () => {
    await GET(request(), context);

    const filters = { startDate: new Date(1500), endDate: new Date(2000) };
    const parameters = { window: 60, steps, ...filters };

    expect(state.getFunnel).toHaveBeenCalledTimes(1);
    expect(state.getFunnel.mock.calls[0]).toEqual(['website', parameters, filters]);
    expect(state.getFunnelTimes).toHaveBeenCalledTimes(1);
    expect(state.getFunnelTimes.mock.calls[0]).toEqual(['website', parameters, filters]);
  });

  test('measures a funnel that stored an event property on a path step', async () => {
    const filters = [{ property: 'plan', operator: 'eq', value: 'pro' }];
    state.reports = [
      { id: 'a', parameters: { window: 60, steps: [{ ...steps[0], filters }, steps[1]] } },
    ];

    const body = await (await GET(request(), context)).json();

    expect(body.data[0].stats).toEqual([{ visitors: 4 }, { visitors: 1 }]);
    expect(state.getFunnel.mock.calls[0][1].steps).toEqual([
      { ...steps[0], filters: [] },
      steps[1],
    ]);
  });

  test('rejects viewers without access to funnels', async () => {
    state.sectionAllowed = false;

    expect((await GET(request(), context)).status).toBe(401);
    expect(state.getReports).not.toHaveBeenCalled();
  });

  test('requires a date range', async () => {
    expect((await GET(request(''), context)).status).toBe(400);
  });
});
