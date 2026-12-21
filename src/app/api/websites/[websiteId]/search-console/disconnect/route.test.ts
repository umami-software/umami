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
  findConnectionUnique: vi.fn(),
  findMapping: vi.fn(),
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
        findUnique: mocks.findConnectionUnique,
        delete: mocks.deleteConnection,
      },
      gscWebsiteProperty: {
        findUnique: mocks.findMapping,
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
  delete process.env.CLOUD_MODE;

  parseRequestMock.mockReset();
  canUpdateWebsiteMock.mockReset();
  getWebsiteMock.mockReset();
  mocks.findConnection.mockReset();
  mocks.findConnectionUnique.mockReset();
  mocks.findMapping.mockReset();
  mocks.deleteMappings.mockReset();
  mocks.deleteConnection.mockReset();
  mocks.transaction.mockReset();

  mockAuth();

  canUpdateWebsiteMock.mockResolvedValue(true);
  getWebsiteMock.mockResolvedValue(website as any);
  mocks.findConnection.mockResolvedValue(connection);
  mocks.findConnectionUnique.mockResolvedValue(connection);
  mocks.findMapping.mockResolvedValue(null);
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

  expect(mocks.findMapping).toHaveBeenCalledWith({
    where: { websiteId: 'website-1' },
    select: { connectionId: true },
  });
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1', teamId: null },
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

test('DELETE disconnects a stored connection even when Google authorization is revoked', async () => {
  // The connection remains in the database after Google revokes its authorization.
  // Disconnect must remove the stored credentials without calling Google APIs.
  mocks.findConnection.mockResolvedValue({
    ...connection,
    encryptedRefreshToken: 'revoked-token',
  });

  const response = await disconnect();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    success: true,
    disconnected: true,
  });

  expect(mocks.deleteMappings).toHaveBeenCalledWith({
    where: { connectionId: 'connection-1' },
  });

  expect(mocks.deleteConnection).toHaveBeenCalledWith({
    where: { id: 'connection-1' },
  });
});

test('DELETE disconnects the website-mapped connection instead of the latest owner connection', async () => {
  mocks.findMapping.mockResolvedValue({ connectionId: 'mapped-connection' });
  mocks.findConnectionUnique.mockResolvedValue({
    id: 'mapped-connection',
    userId: 'user-1',
    teamId: null,
  });

  const response = await disconnect();

  expect(response.status).toBe(200);
  expect(mocks.findConnectionUnique).toHaveBeenCalledWith({
    where: { id: 'mapped-connection' },
  });
  expect(mocks.findConnection).not.toHaveBeenCalled();
  expect(mocks.deleteMappings).toHaveBeenCalledWith({
    where: { connectionId: 'mapped-connection' },
  });
  expect(mocks.deleteConnection).toHaveBeenCalledWith({
    where: { id: 'mapped-connection' },
  });
});

test('DELETE does not disconnect a mapped connection owned by a previous website owner', async () => {
  mocks.findMapping.mockResolvedValue({ connectionId: 'previous-owner-connection' });
  mocks.findConnectionUnique.mockResolvedValue({
    id: 'previous-owner-connection',
    userId: 'user-2',
    teamId: null,
  });

  const response = await disconnect();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({ success: true, disconnected: true });
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1', teamId: null },
    orderBy: { updatedAt: 'desc' },
  });
  expect(mocks.deleteMappings).toHaveBeenCalledWith({
    where: { connectionId: 'connection-1' },
  });
  expect(mocks.deleteConnection).toHaveBeenCalledWith({
    where: { id: 'connection-1' },
  });
  expect(mocks.deleteConnection).not.toHaveBeenCalledWith({
    where: { id: 'previous-owner-connection' },
  });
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
    where: { teamId: 'team-1', userId: null },
    orderBy: { updatedAt: 'desc' },
  });
});

test('DELETE returns a server error when the transaction fails', async () => {
  mocks.transaction.mockRejectedValue(new Error('Database failure'));

  const response = await disconnect();

  expect(response.status).toBe(500);
});
