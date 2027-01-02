import { beforeEach, expect, test, vi } from 'vitest';
import { getQueryFilters } from '@/lib/request';
import { getRevenueStatsSeries } from '@/queries/sql/revenue/getRevenueStatsSeries';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: async (request: Request, schema: { parse: (query: unknown) => unknown }) => ({
    auth: {},
    query: schema.parse(Object.fromEntries(new URL(request.url).searchParams)),
  }),
  getQueryFilters: vi.fn(),
}));
vi.mock('@/permissions', () => ({ canViewWebsiteSection: async () => true }));
vi.mock('@/queries/sql/revenue/getRevenueStatsSeries', () => ({ getRevenueStatsSeries: vi.fn() }));

const startDate = '2026-01-08T00:00:00.000Z';
const endDate = '2026-01-14T23:59:59.999Z';

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getQueryFilters).mockResolvedValue({
    startDate: new Date(startDate),
    endDate: new Date(endDate),
  });
  vi.mocked(getRevenueStatsSeries).mockResolvedValue([]);
});

test.each([
  { currency: 'USD', startDate, endDate },
  { currency: 'USD', startAt: String(Date.parse(startDate)), endAt: String(Date.parse(endDate)) },
])('passes a complete timestamp range for $currency revenue', async query => {
  const url = new URL('https://example.org/api/websites/website-1/revenue/stats/series');
  url.search = new URLSearchParams(query as Record<string, string>).toString();

  const response = await GET(new Request(url), {
    params: Promise.resolve({ websiteId: 'website-1' }),
  });

  expect(response.status).toBe(200);
  expect(getQueryFilters).toHaveBeenCalledWith(
    expect.objectContaining({ startAt: Date.parse(startDate), endAt: Date.parse(endDate) }),
    'website-1',
  );
});
