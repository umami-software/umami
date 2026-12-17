import JSZip from 'jszip';
import { beforeEach, expect, test, vi } from 'vitest';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { canViewAuthenticatedWebsite } from '@/permissions';
import { getEventMetrics, getPageviewMetrics, getSessionMetrics } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewAuthenticatedWebsite: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getEventMetrics: vi.fn(),
  getPageviewMetrics: vi.fn(),
  getSessionMetrics: vi.fn(),
}));

const paths = Array.from({ length: 520 }, (_, i) => ({ x: `/docs/page-${i + 1}`, y: 1 }));

// Behaves like the real metric queries: 500 rows unless a limit is passed.
function metrics(_websiteId: string, { limit = 500, offset = 0 }: any) {
  return Promise.resolve(paths.slice(+offset, +offset + +limit));
}

const params = Promise.resolve({ websiteId: 'website-1' });

async function exportPages(query: Record<string, number>) {
  vi.mocked(parseRequest).mockResolvedValue({ auth: {}, query, error: undefined } as any);

  const response = await GET(new Request('http://localhost/api/websites/website-1/export'), {
    params,
  });
  const { zip } = await response.json();
  const csv = await (await JSZip.loadAsync(zip, { base64: true }))
    .file('pages.csv')
    .async('string');

  return csv.trim().split(/\r?\n/).slice(1);
}

beforeEach(() => {
  vi.mocked(getQueryFilters).mockResolvedValue({} as any);
  vi.mocked(canViewAuthenticatedWebsite).mockResolvedValue(true);
  vi.mocked(getEventMetrics).mockImplementation(metrics as any);
  vi.mocked(getPageviewMetrics).mockImplementation(metrics as any);
  vi.mocked(getSessionMetrics).mockImplementation(metrics as any);
});

test('pageSize returns more than 500 rows', async () => {
  const rows = await exportPages({ pageSize: 1000 });

  expect(rows).toHaveLength(520);
});

test('page returns the next rows', async () => {
  const rows = await exportPages({ page: 2 });

  expect(rows).toHaveLength(20);
  expect(rows[0]).toBe('/docs/page-501,1');
});
