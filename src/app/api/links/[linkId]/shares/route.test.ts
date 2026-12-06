import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewLink } from '@/permissions';
import { getSharesByEntityId } from '@/queries/prisma';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

// Like the real check, viewing a link is allowed by a share token for that link.
vi.mock('@/permissions', () => ({
  canUpdateLink: vi.fn(),
  canViewLink: vi.fn(
    async ({ user, shareToken }, linkId) => !!user || shareToken?.linkId === linkId,
  ),
}));

vi.mock('@/queries/prisma', () => ({
  createShare: vi.fn(),
  getSharesByEntityId: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const getSharesByEntityIdMock = vi.mocked(getSharesByEntityId);

const query = { page: 1, pageSize: 20, search: undefined };

function getShares() {
  return GET(new Request('http://localhost/api/links/link-1/shares'), {
    params: Promise.resolve({ linkId: 'link-1' }),
  });
}

beforeEach(() => {
  parseRequestMock.mockReset();
  getSharesByEntityIdMock.mockReset();
  vi.mocked(canViewLink).mockClear();
});

// Each share slug is its own access link. Someone given one share must not be able to
// list the others, or revoking their share would not remove their access.
test('GET denies a caller who only has a share token for the link', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { shareToken: { linkId: 'link-1' } },
    query,
    error: undefined,
  } as any);

  const response = await getShares();

  expect(response.status).toBe(401);
  expect(getSharesByEntityIdMock).not.toHaveBeenCalled();
});

test('GET lists shares for a signed-in user who can view the link', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query,
    error: undefined,
  } as any);
  getSharesByEntityIdMock.mockResolvedValue({ data: [], count: 0 } as any);

  const response = await getShares();

  expect(response.status).toBe(200);
  expect(getSharesByEntityIdMock).toHaveBeenCalledWith('link-1', query);
});
