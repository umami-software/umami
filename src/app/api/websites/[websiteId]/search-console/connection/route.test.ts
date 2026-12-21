import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  parseRequest: vi.fn(),
  canUpdateWebsite: vi.fn(),
  getWebsite: vi.fn(),
  findConnection: vi.fn(),
  findConnectionUnique: vi.fn(),
  findMapping: vi.fn(),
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
      },
      gscWebsiteProperty: {
        findUnique: mocks.findMapping,
      },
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
  googleEmail: 'user@example.com',
};

const parseRequestMock = vi.mocked(parseRequest);
const canUpdateWebsiteMock = vi.mocked(canUpdateWebsite);
const getWebsiteMock = vi.mocked(getWebsite);

async function getConnection() {
  return GET(new Request('http://localhost/api/websites/website-1/search-console/connection'), {
    params,
  });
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

  mockAuth();

  canUpdateWebsiteMock.mockResolvedValue(true);
  getWebsiteMock.mockResolvedValue(website as any);
  mocks.findConnection.mockResolvedValue(connection);
  mocks.findConnectionUnique.mockResolvedValue(connection);
  mocks.findMapping.mockResolvedValue({
    connectionId: 'connection-1',
    propertyUrl: 'https://example.com/',
  });
});

// GET: connection status

test('GET returns the connected account and selected property', async () => {
  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    connected: true,
    googleEmail: 'user@example.com',
    propertyUrl: 'https://example.com/',
  });

  expect(mocks.findConnectionUnique).toHaveBeenCalledWith({
    where: { id: 'connection-1' },
    select: { id: true, googleEmail: true, userId: true, teamId: true },
  });
  expect(mocks.findConnection).not.toHaveBeenCalled();

  expect(mocks.findMapping).toHaveBeenCalledWith({
    where: { websiteId: 'website-1' },
    select: { connectionId: true, propertyUrl: true },
  });
});

test('GET returns connected account without a selected property', async () => {
  mocks.findMapping.mockResolvedValue(null);

  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    connected: true,
    googleEmail: 'user@example.com',
    propertyUrl: null,
  });
});

test('GET does not return a property belonging to another connection', async () => {
  mocks.findMapping.mockResolvedValue({
    connectionId: 'another-connection',
    propertyUrl: 'https://old.example.com/',
  });

  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    connected: true,
    googleEmail: 'user@example.com',
    propertyUrl: null,
  });
});

test('GET ignores a mapped connection owned by a previous website owner', async () => {
  mocks.findMapping.mockResolvedValue({
    connectionId: 'previous-owner-connection',
    propertyUrl: 'https://previous.example.com/',
  });
  mocks.findConnectionUnique.mockResolvedValue({
    id: 'previous-owner-connection',
    userId: 'user-2',
    teamId: null,
    googleEmail: 'previous@example.com',
  });

  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    connected: true,
    googleEmail: 'user@example.com',
    propertyUrl: null,
  });
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1', teamId: null },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, googleEmail: true, userId: true, teamId: true },
  });
});

test('GET returns disconnected status when no Google connection exists', async () => {
  mocks.findMapping.mockResolvedValue(null);
  mocks.findConnection.mockResolvedValue(null);

  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    connected: false,
    googleEmail: null,
    propertyUrl: null,
  });

  expect(mocks.findMapping).toHaveBeenCalled();
  expect(mocks.findConnection).toHaveBeenCalled();
});

test('GET rejects cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');

  const response = await getConnection();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET returns parseRequest errors', async () => {
  const errorResponse = Response.json({ error: 'Unauthorized' }, { status: 401 });

  parseRequestMock.mockResolvedValue({
    error: () => errorResponse,
  } as any);

  const response = await getConnection();

  expect(response).toBe(errorResponse);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET rejects users without website update permission', async () => {
  canUpdateWebsiteMock.mockResolvedValue(false);

  const response = await getConnection();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET rejects websites without an owner', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: null,
  } as any);

  const response = await getConnection();
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.message).toContain('no owner');
  expect(mocks.findConnection).not.toHaveBeenCalled();
});

test('GET uses team ownership for team websites', async () => {
  mocks.findMapping.mockResolvedValue(null);
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: 'team-1',
  } as any);

  const response = await getConnection();

  expect(response.status).toBe(200);
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { teamId: 'team-1', userId: null },
    orderBy: { updatedAt: 'desc' },
    select: { id: true, googleEmail: true, userId: true, teamId: true },
  });
});
