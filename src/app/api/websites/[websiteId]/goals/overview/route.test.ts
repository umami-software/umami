import { beforeEach, describe, expect, test, vi } from 'vitest';

const state = vi.hoisted(() => ({
  sectionAllowed: true,
  reports: [] as any[],
  getReports: vi.fn(),
  getGoalsStats: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: async () => state.sectionAllowed,
}));
vi.mock('@/queries/prisma', () => ({ getReports: state.getReports }));
vi.mock('@/queries/sql/goals/getGoal', () => ({ getGoalsStats: state.getGoalsStats }));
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

describe('GET goals overview', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    state.sectionAllowed = true;
    state.reports = [
      { id: 'a', websiteId: 'website', type: 'goal', parameters: { type: 'path', value: '/a' } },
      { id: 'broken', websiteId: 'website', type: 'goal', parameters: { type: 'path' } },
    ];
    state.getReports.mockImplementation(async () => ({
      data: state.reports,
      count: state.reports.length,
      page: 1,
      pageSize: 10,
    }));
    state.getGoalsStats.mockResolvedValue({ a: { num: 1, total: 4 } });
  });

  test('returns the page of goals with each goal’s stats', async () => {
    const response = await GET(request('startAt=1000&endAt=2000&page=2&search=sign'), context);
    const body = await response.json();

    expect(state.getReports.mock.calls[0][1]).toMatchObject({ page: 2, search: 'sign' });
    expect(body.count).toBe(2);
    expect(body.data.map(({ id, stats }: any) => [id, stats])).toEqual([
      ['a', { num: 1, total: 4 }],
      ['broken', null],
    ]);
  });

  // One stats query for the whole page, with only the goals whose parameters parse.
  test('measures the page’s goals together for the normalized dates', async () => {
    await GET(request(), context);

    expect(state.getGoalsStats).toHaveBeenCalledTimes(1);
    expect(state.getGoalsStats.mock.calls[0]).toEqual([
      'website',
      [{ id: 'a', type: 'path', value: '/a' }],
      { startDate: new Date(1500), endDate: new Date(2000) },
      { startDate: new Date(1500), endDate: new Date(2000) },
    ]);
  });

  test('rejects viewers without access to goals', async () => {
    state.sectionAllowed = false;

    expect((await GET(request(), context)).status).toBe(401);
    expect(state.getReports).not.toHaveBeenCalled();
  });

  test('requires a date range', async () => {
    expect((await GET(request(''), context)).status).toBe(400);
  });
});
