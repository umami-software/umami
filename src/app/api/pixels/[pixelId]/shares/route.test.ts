import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewPixel } from '@/permissions';
import { getSharesByEntityId } from '@/queries/prisma';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

// Like the real check, viewing a pixel is allowed by a share token for that pixel.
vi.mock('@/permissions', () => ({
  canUpdatePixel: vi.fn(),
  canViewPixel: vi.fn(
    async ({ user, shareToken }, pixelId) => !!user || shareToken?.pixelId === pixelId,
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
  return GET(new Request('http://localhost/api/pixels/pixel-1/shares'), {
    params: Promise.resolve({ pixelId: 'pixel-1' }),
  });
}

beforeEach(() => {
  parseRequestMock.mockReset();
  getSharesByEntityIdMock.mockReset();
  vi.mocked(canViewPixel).mockClear();
});

// Each share slug is its own access link. Someone given one share must not be able to
// list the others, or revoking their share would not remove their access.
test('GET denies a caller who only has a share token for the pixel', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { shareToken: { pixelId: 'pixel-1' } },
    query,
    error: undefined,
  } as any);

  const response = await getShares();

  expect(response.status).toBe(401);
  expect(getSharesByEntityIdMock).not.toHaveBeenCalled();
});

test('GET lists shares for a signed-in user who can view the pixel', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query,
    error: undefined,
  } as any);
  getSharesByEntityIdMock.mockResolvedValue({ data: [], count: 0 } as any);

  const response = await getShares();

  expect(response.status).toBe(200);
  expect(getSharesByEntityIdMock).toHaveBeenCalledWith('pixel-1', query);
});
