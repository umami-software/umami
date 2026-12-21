import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';
import { DELETE } from './route';

const mocks = vi.hoisted(() => ({
  parseRequest: vi.fn(),
  canUpdateWebsite: vi.fn(),
  getWebsite: vi.fn(),
  findConnection: vi.fn(),
  deleteMappings: vi.fn(),
  deleteConnection: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock('@/lib/request', () => ({
  parseRequest: mocks.parseRequest,
}));

vi.mock('@/permissions', () => ({
  canUpdateWebsite: mocks.canUpdateWebsite,
}));

vi.mock('@/queries/prisma', () => ({
  getWebsite: mocks.getWebsite,
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      gscConnection: {
        findFirst: mocks.findConnection,
        delete: mocks.deleteConnection,
      },
      gscWebsiteProperty: {
        deleteMany: mocks.deleteMappings,
      },
      $transaction: mocks.transaction,
    },
  },
}));

const params = Promise.resolve({ websiteId: 'website-1' });

const website = {
  id: 'website-1',
  userId: 'user-1',
  teamId: null,
};

const connection = {
  id: 'connection-1',
  userId: 'user-1',
  teamId: null,
};

const parseRequestMock = vi.mocked(parseRequest);
const canUpdateWebsiteMock = vi.mocked(canUpdateWebsite);
const getWebsiteMock = vi.mocked(getWebsite);

async function disconnect() {
  return DELETE(
    new Request('http://localhost/api/websites/website-1/search-console/disconnect', {
      method: 'DELETE',
    }),
    { params },
  );
}

function mockAuth() {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    error: undefined,
  } as any);
}

beforeEach(() => {
  vi.unstubAllEnvs();

  parseRequestMock.mockReset();
  canUpdateWebsiteMock.mockReset();
  getWebsiteMock.mockReset();
  mocks.findConnection.mockReset();
  mocks.deleteMappings.mockReset();
  mocks.deleteConnection.mockReset();
  mocks.transaction.mockReset();

  mockAuth();

  canUpdateWebsiteMock.mockResolvedValue(true);
  getWebsiteMock.mockResolvedValue(website as any);
  mocks.findConnection.mockResolvedValue(connection);
  mocks.deleteMappings.mockResolvedValue({ count: 1 });
  mocks.deleteConnection.mockResolvedValue(connection);
  mocks.transaction.mockResolvedValue([]);
});

// DELETE: disconnect Google account

test('DELETE disconnects the Google account and removes its property mappings', async () => {
  const response = await disconnect();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    success: true,
    disconnected: true,
  });

  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1' },
    orderBy: { updatedAt: 'desc' },
  });

  expect(mocks.deleteMappings).toHaveBeenCalledWith({
    where: { connectionId: 'connection-1' },
  });

  expect(mocks.deleteConnection).toHaveBeenCalledWith({
    where: { id: 'connection-1' },
  });

  expect(mocks.transaction).toHaveBeenCalledWith([expect.anything(), expect.anything()]);
});

test('DELETE succeeds when no Google connection exists', async () => {
  mocks.findConnection.mockResolvedValue(null);

  const response = await disconnect();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    success: true,
    disconnected: false,
  });

  expect(mocks.deleteMappings).not.toHaveBeenCalled();
  expect(mocks.deleteConnection).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
});

test('DELETE rejects cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');

  const response = await disconnect();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('DELETE returns parseRequest errors', async () => {
  const errorResponse = Response.json({ error: 'Unauthorized' }, { status: 401 });

  parseRequestMock.mockResolvedValue({
    error: () => errorResponse,
  } as any);

  const response = await disconnect();

  expect(response).toBe(errorResponse);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('DELETE rejects users without website update permission', async () => {
  canUpdateWebsiteMock.mockResolvedValue(false);

  const response = await disconnect();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('DELETE rejects websites without an owner', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: null,
  } as any);

  const response = await disconnect();

  expect(response.status).toBe(401);
  expect(mocks.findConnection).not.toHaveBeenCalled();
  expect(mocks.transaction).not.toHaveBeenCalled();
});

test('DELETE uses team ownership for team websites', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: 'team-1',
  } as any);

  const response = await disconnect();

  expect(response.status).toBe(200);
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { teamId: 'team-1' },
    orderBy: { updatedAt: 'desc' },
  });
});

test('DELETE returns a server error when the transaction fails', async () => {
  mocks.transaction.mockRejectedValue(new Error('Database failure'));

  const response = await disconnect();

  expect(response.status).toBe(500);
});
