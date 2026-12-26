import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { getSessionMetrics } from '@/queries/sql';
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
  getChannelMetrics: vi.fn(),
  getEventMetrics: vi.fn(),
  getPageviewMetrics: vi.fn(),
  getSessionMetrics: vi.fn(),
}));

const params = Promise.resolve({ websiteId: 'website-1' });

function websiteShare(parameters: Record<string, boolean>) {
  return { shareType: ENTITY_TYPE.website, websiteId: 'website-1', parameters };
}

async function getMetrics(shareToken: any, type: string) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { shareToken },
    query: { type },
    error: undefined,
  } as any);

  return GET(new Request(`http://localhost/api/websites/website-1/metrics?type=${type}`), {
    params,
  });
}

beforeEach(() => {
  vi.mocked(getQueryFilters).mockResolvedValue({} as any);
  vi.mocked(getSessionMetrics).mockReset();
  vi.mocked(getSessionMetrics).mockResolvedValue([{ x: 'customer-1', y: 1 }] as any);
});

// Distinct IDs identify individual visitors (often customer ids or emails), so a share
// link only lists them when the owner chose to share the Sessions section.
test('shares without the Sessions section cannot list distinct ids', async () => {
  const response = await getMetrics(
    websiteShare({ overview: true, sessions: false }),
    'distinctId',
  );

  expect(response.status).toBe(401);
  expect(getSessionMetrics).not.toHaveBeenCalled();
});

// Board shares never include Sessions, so their links must not list distinct ids either.
test('board shares cannot list distinct ids', async () => {
  const response = await getMetrics(
    { shareType: ENTITY_TYPE.board, websiteIds: ['website-1'], parameters: {} },
    'distinctId',
  );

  expect(response.status).toBe(401);
  expect(getSessionMetrics).not.toHaveBeenCalled();
});

test('shares with the Sessions section can list distinct ids', async () => {
  const response = await getMetrics(websiteShare({ overview: true, sessions: true }), 'distinctId');

  expect(response.status).toBe(200);
});

// The restriction is specific to distinct ids: other session metrics are aggregates the
// Overview shows on every website share.
test('shares without the Sessions section still get other session metrics', async () => {
  const response = await getMetrics(websiteShare({ overview: true, sessions: false }), 'browser');

  expect(response.status).toBe(200);
});
