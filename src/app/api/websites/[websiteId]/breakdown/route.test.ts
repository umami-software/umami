import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { getBreakdown } from '@/queries/sql/breakdown/getBreakdown';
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

vi.mock('@/queries/sql/breakdown/getBreakdown', () => ({
  getBreakdown: vi.fn(),
}));

const params = Promise.resolve({ websiteId: 'website-1' });

async function getBreakdownResponse(parameters: Record<string, boolean>, fields: string[]) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: {
      shareToken: { shareType: ENTITY_TYPE.website, websiteId: 'website-1', parameters },
    },
    query: { fields },
    error: undefined,
  } as any);

  return GET(new Request('http://localhost/api/websites/website-1/breakdown'), { params });
}

beforeEach(() => {
  vi.mocked(getQueryFilters).mockResolvedValue({} as any);
  vi.mocked(getBreakdown).mockReset();
  vi.mocked(getBreakdown).mockResolvedValue([] as any);
});

// Breakdown can group by Distinct ID, which would list individual visitors, so it follows
// the same Sessions rule as the metrics and values routes.
test('shares without the Sessions section cannot break down by distinct id', async () => {
  const response = await getBreakdownResponse({ breakdown: true, sessions: false }, [
    'path',
    'distinctId',
  ]);

  expect(response.status).toBe(401);
  expect(getBreakdown).not.toHaveBeenCalled();
});

test('shares with the Sessions section can break down by distinct id', async () => {
  const response = await getBreakdownResponse({ breakdown: true, sessions: true }, ['distinctId']);

  expect(response.status).toBe(200);
});

test('shares without the Sessions section can still break down by other fields', async () => {
  const response = await getBreakdownResponse({ breakdown: true, sessions: false }, [
    'path',
    'browser',
  ]);

  expect(response.status).toBe(200);
});
