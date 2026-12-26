import JSZip from 'jszip';
import { beforeEach, expect, test, vi } from 'vitest';
import { checkAuth } from '@/lib/auth';
import { canViewAuthenticatedWebsite } from '@/permissions';
import { getEventMetrics, getPageviewMetrics, getSessionMetrics } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/auth', () => ({ checkAuth: vi.fn() }));
vi.mock('@/lib/load', () => ({ fetchAccount: vi.fn(), fetchWebsite: vi.fn() }));
vi.mock('@/permissions', () => ({ canViewAuthenticatedWebsite: vi.fn() }));
vi.mock('@/queries/prisma', () => ({ getWebsiteSegment: vi.fn() }));
vi.mock('@/queries/sql', () => ({
  getEventMetrics: vi.fn(),
  getPageviewMetrics: vi.fn(),
  getSessionMetrics: vi.fn(),
}));

const queries = [getEventMetrics, getPageviewMetrics, getSessionMetrics].map(fn => vi.mocked(fn));

function exportWebsite(params = '') {
  return GET(new Request(`http://localhost/api/websites/w1/export?startAt=1&endAt=2${params}`), {
    params: Promise.resolve({ websiteId: 'w1' }),
  });
}

function getRequestedLimits() {
  return queries.flatMap(query => query.mock.calls.map((call: any[]) => call[1].limit));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(checkAuth).mockResolvedValue({ user: { id: 'u1' } } as any);
  vi.mocked(canViewAuthenticatedWebsite).mockResolvedValue(true);
  queries.forEach(query => {
    query.mockResolvedValue([{ x: '/a', t: '', y: 1 }] as any);
  });
});

// The queries cut off at their own default, so a list that misses the limit loses rows without
// any sign in the response (#4928).
test.each([
  ['the default', '', 500],
  ['the requested limit', '&limit=1000', 1000],
  ['the largest allowed limit', '&limit=10000', 10000],
])('applies %s to all seven CSVs', async (_, params, limit) => {
  const response = await exportWebsite(params);
  const { zip } = await response.json();

  expect(response.status).toBe(200);
  expect(getRequestedLimits()).toEqual(Array(7).fill(limit));
  expect(Object.keys((await JSZip.loadAsync(zip, { base64: true })).files)).toHaveLength(7);
});

// Lowering the limit quietly would be the same silent cut-off, so the caller has to be told.
test.each(['10001', '0', '-1', '1.5', 'all'])('rejects a limit of %s', async limit => {
  const response = await exportWebsite(`&limit=${limit}`);

  expect(response.status).toBe(400);
  expect(getRequestedLimits()).toEqual([]);
});
