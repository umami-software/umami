import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { getWebsiteSegments } from '@/queries/prisma';
import { getValues } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

// Use the real share permission logic so the test covers how share settings are scoped.
vi.mock('@/permissions', async () => import('@/permissions/share'));

vi.mock('@/permissions/website', () => ({
  canViewWebsite: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  getWebsiteSegments: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getValues: vi.fn(),
}));

const params = Promise.resolve({ websiteId: 'website-1' });

async function getValuesResponse(parameters: Record<string, boolean>, type: string) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: {
      shareToken: { shareType: ENTITY_TYPE.website, websiteId: 'website-1', parameters },
    },
    query: { type },
    error: undefined,
  } as any);

  return GET(new Request(`http://localhost/api/websites/website-1/values?type=${type}`), {
    params,
  });
}

beforeEach(() => {
  vi.mocked(getQueryFilters).mockResolvedValue({} as any);
  vi.mocked(getWebsiteSegments).mockReset();
  vi.mocked(getWebsiteSegments).mockResolvedValue({ data: [{ name: 'Paying customers' }] } as any);
  vi.mocked(getValues).mockResolvedValue([{ value: 'Chrome' }] as any);
});

// Segment and cohort names are filter options. When the owner turns filters off for a share,
// the link must not reveal them, just as the segments route refuses to list them.
test.each(['segment', 'cohort'])(
  'shares with filters turned off cannot list %s names',
  async type => {
    const response = await getValuesResponse({ overview: true, allowFilter: false }, type);

    expect(response.status).toBe(401);
    expect(getWebsiteSegments).not.toHaveBeenCalled();
  },
);

test('shares with filters turned on can list segment names', async () => {
  const response = await getValuesResponse({ overview: true, allowFilter: true }, 'segment');

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual([{ value: 'Paying customers' }]);
});

// The filters setting only hides segment and cohort names: other values lists are still
// served to the pages the share includes.
test('shares with filters turned off still get other values', async () => {
  const response = await getValuesResponse({ overview: true, allowFilter: false }, 'browser');

  expect(response.status).toBe(200);
});
