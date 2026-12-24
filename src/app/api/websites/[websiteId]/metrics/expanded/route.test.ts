import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { getSessionExpandedMetrics } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

// Use the real share permission logic so the test covers how share sections are scoped.
vi.mock('@/permissions', async () => import('@/permissions/share'));

vi.mock('@/permissions/website', () => ({
  canViewWebsite: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getChannelExpandedMetrics: vi.fn(),
  getEventExpandedMetrics: vi.fn(),
  getPageviewExpandedMetrics: vi.fn(),
  getSessionExpandedMetrics: vi.fn(),
}));

const params = Promise.resolve({ websiteId: 'website-1' });

async function getExpandedMetrics(parameters: Record<string, boolean>, type: string) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: {
      shareToken: { shareType: ENTITY_TYPE.website, websiteId: 'website-1', parameters },
    },
    query: { type },
    error: undefined,
  } as any);

  return GET(new Request(`http://localhost/api/websites/website-1/metrics/expanded?type=${type}`), {
    params,
  });
}

beforeEach(() => {
  vi.mocked(getQueryFilters).mockResolvedValue({} as any);
  vi.mocked(getSessionExpandedMetrics).mockReset();
  vi.mocked(getSessionExpandedMetrics).mockResolvedValue([{ name: 'customer-1' }] as any);
});

// Distinct IDs identify individual visitors, so an Overview-only share link must not be
// able to page through them in the expanded view.
test('shares without the Sessions section cannot list distinct ids', async () => {
  const response = await getExpandedMetrics({ overview: true, sessions: false }, 'distinctId');

  expect(response.status).toBe(401);
  expect(getSessionExpandedMetrics).not.toHaveBeenCalled();
});

test('shares with the Sessions section can list distinct ids', async () => {
  const response = await getExpandedMetrics({ overview: true, sessions: true }, 'distinctId');

  expect(response.status).toBe(200);
});

test('shares without the Sessions section still get other expanded session metrics', async () => {
  const response = await getExpandedMetrics({ overview: true, sessions: false }, 'browser');

  expect(response.status).toBe(200);
});
