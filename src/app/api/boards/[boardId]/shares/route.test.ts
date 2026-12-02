import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewBoard } from '@/permissions';
import { getSharesByEntityId } from '@/queries/prisma';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

// Like the real check, viewing a board is allowed by a share token for that board.
vi.mock('@/permissions', () => ({
  canUpdateBoard: vi.fn(),
  canViewBoard: vi.fn(
    async ({ user, shareToken }, boardId) => !!user || shareToken?.boardId === boardId,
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
  return GET(new Request('http://localhost/api/boards/board-1/shares'), {
    params: Promise.resolve({ boardId: 'board-1' }),
  });
}

beforeEach(() => {
  parseRequestMock.mockReset();
  getSharesByEntityIdMock.mockReset();
  vi.mocked(canViewBoard).mockClear();
});

// Each share slug is its own access link. Someone given one share must not be able to
// list the others, or revoking their share would not remove their access.
test('GET denies a caller who only has a share token for the board', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { shareToken: { boardId: 'board-1' } },
    query,
    error: undefined,
  } as any);

  const response = await getShares();

  expect(response.status).toBe(401);
  expect(getSharesByEntityIdMock).not.toHaveBeenCalled();
});

test('GET lists shares for a signed-in user who can view the board', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query,
    error: undefined,
  } as any);
  getSharesByEntityIdMock.mockResolvedValue({ data: [], count: 0 } as any);

  const response = await getShares();

  expect(response.status).toBe(200);
  expect(getSharesByEntityIdMock).toHaveBeenCalledWith('board-1', query);
});
