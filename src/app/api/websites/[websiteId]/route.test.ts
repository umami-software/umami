import { beforeEach, expect, test, vi } from 'vitest';
import { ENTITY_TYPE } from '@/lib/constants';
import { parseRequest } from '@/lib/request';
import { canViewWebsite } from '@/permissions/website';
import { getWebsite } from '@/queries/prisma';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

// Use the real share permission logic so the test covers how share tokens are scoped.
vi.mock('@/permissions', async () => ({
  ...(await import('@/permissions/share')),
  canDeleteWebsite: vi.fn(),
  canUpdateWebsite: vi.fn(),
}));

vi.mock('@/permissions/website', () => ({
  canViewWebsite: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  createShare: vi.fn(),
  deleteSharesByEntityId: vi.fn(),
  deleteWebsite: vi.fn(),
  getShareByEntityId: vi.fn(),
  getWebsite: vi.fn(),
  updateWebsite: vi.fn(),
}));

const params = Promise.resolve({ websiteId: 'website-1' });

async function getWebsiteResponse(auth: any) {
  vi.mocked(parseRequest).mockResolvedValue({ auth, error: undefined } as any);

  const response = await GET(new Request('http://localhost/api/websites/website-1'), { params });

  return { status: response.status, body: await response.json() };
}

beforeEach(() => {
  vi.mocked(canViewWebsite).mockReset();
  vi.mocked(getWebsite).mockResolvedValue({
    id: 'website-1',
    name: 'Example',
    shareId: 'full-site-share',
  } as any);
});

// shareId is the slug of the website's newest share. A board link, or a website share limited
// to a few pages, could open that slug to reach sections its own share leaves out.
test('board share holders do not get the website share slug', async () => {
  const { status, body } = await getWebsiteResponse({
    shareToken: { shareType: ENTITY_TYPE.board, websiteIds: ['website-1'], parameters: {} },
  });

  expect(status).toBe(200);
  expect(body.name).toBe('Example');
  expect(body.shareId).toBeNull();
});

test('website share holders do not get the newest share slug', async () => {
  const { body } = await getWebsiteResponse({
    shareToken: {
      shareType: ENTITY_TYPE.website,
      websiteId: 'website-1',
      parameters: { overview: true },
    },
  });

  expect(body.shareId).toBeNull();
});

// Signed-in users who can view the website already see its share links in settings.
test('signed-in users still get the share slug', async () => {
  vi.mocked(canViewWebsite).mockResolvedValue(true);

  const { body } = await getWebsiteResponse({ user: { id: 'user-1' } });

  expect(body.shareId).toBe('full-site-share');
});
