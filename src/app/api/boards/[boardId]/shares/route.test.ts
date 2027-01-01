import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canUpdateBoard, canViewBoard, canViewBoardEntities } from '@/permissions';
import { createShare, getBoard, getSharesByEntityId } from '@/queries/prisma';
import { GET, POST } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

// Like the real check, viewing a board is allowed by a share token for that board.
vi.mock('@/permissions', () => ({
  canUpdateBoard: vi.fn(),
  canViewBoard: vi.fn(
    async ({ user, shareToken }, boardId) => !!user || shareToken?.boardId === boardId,
  ),
  canViewBoardEntities: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  createShare: vi.fn(),
  getBoard: vi.fn(),
  getSharesByEntityId: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const getSharesByEntityIdMock = vi.mocked(getSharesByEntityId);
const createShareMock = vi.mocked(createShare);
const getBoardMock = vi.mocked(getBoard);

const query = { page: 1, pageSize: 20, search: undefined };

function getShares() {
  return GET(new Request('http://localhost/api/boards/board-1/shares'), {
    params: Promise.resolve({ boardId: 'board-1' }),
  });
}

function postShare() {
  return POST(new Request('http://localhost/api/boards/board-1/shares', { method: 'POST' }), {
    params: Promise.resolve({ boardId: 'board-1' }),
  });
}

beforeEach(() => {
  parseRequestMock.mockReset();
  getSharesByEntityIdMock.mockReset();
  createShareMock.mockReset();
  getBoardMock.mockReset();
  vi.mocked(canViewBoard).mockClear();
  vi.mocked(canUpdateBoard).mockReset();
  vi.mocked(canViewBoardEntities).mockReset();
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

test('POST requires a data source entity when sharing a scoped website board', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: { name: 'Client share', parameters: { allowFilter: true } },
    error: undefined,
  } as any);
  vi.mocked(canUpdateBoard).mockResolvedValue(true);
  getBoardMock.mockResolvedValue({ id: 'board-1', type: 'website', parameters: {} } as any);

  const response = await postShare();

  expect(response.status).toBe(400);
  expect(createShareMock).not.toHaveBeenCalled();
});

test('POST validates access and saves the selected website on a website board share', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: {
      name: 'Client share',
      parameters: { allowFilter: true, websiteId: 'site-1', pixelId: 'ignored' },
    },
    error: undefined,
  } as any);
  vi.mocked(canUpdateBoard).mockResolvedValue(true);
  vi.mocked(canViewBoardEntities).mockResolvedValue(true);
  getBoardMock.mockResolvedValue({ id: 'board-1', type: 'website', parameters: {} } as any);
  createShareMock.mockResolvedValue({ id: 'share-1' } as any);

  const response = await postShare();

  expect(response.status).toBe(200);
  expect(canViewBoardEntities).toHaveBeenCalledWith({ user: { id: 'user-1' } }, 'website', {
    websiteId: 'site-1',
  });
  expect(createShareMock).toHaveBeenCalledWith(
    expect.objectContaining({
      entityId: 'board-1',
      name: 'Client share',
      parameters: { allowFilter: true, websiteId: 'site-1' },
    }),
  );
});
