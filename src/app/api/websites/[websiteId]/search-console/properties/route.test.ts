import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';
import { DELETE, GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  parseRequest: vi.fn(),
  canUpdateWebsite: vi.fn(),
  getWebsite: vi.fn(),
  decryptGscToken: vi.fn(),
  getGscOAuthConfig: vi.fn(),
  getGscSiteProperties: vi.fn(),
  refreshGscAccessToken: vi.fn(),
  findConnection: vi.fn(),
  findConnectionUnique: vi.fn(),
  findMapping: vi.fn(),
  upsertMapping: vi.fn(),
  deleteMappings: vi.fn(),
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
        upsert: mocks.upsertMapping,
        deleteMany: mocks.deleteMappings,
      },
    },
  },
}));

vi.mock('@/lib/google-search-console/crypto', () => ({
  decryptGscToken: mocks.decryptGscToken,
}));

vi.mock('@/lib/google-search-console/oauth', () => ({
  getGscOAuthConfig: mocks.getGscOAuthConfig,
  getGscSiteProperties: mocks.getGscSiteProperties,
  refreshGscAccessToken: mocks.refreshGscAccessToken,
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
  encryptedRefreshToken: 'encrypted-token',
};

const properties = [
  {
    siteUrl: 'https://example.com/',
    permissionLevel: 'siteOwner',
  },
  {
    siteUrl: 'sc-domain:example.org',
    permissionLevel: 'siteFullUser',
  },
];

const parseRequestMock = vi.mocked(parseRequest);
const canUpdateWebsiteMock = vi.mocked(canUpdateWebsite);
const getWebsiteMock = vi.mocked(getWebsite);

function mockAuth(body?: Record<string, unknown>) {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body,
    error: undefined,
  } as any);
}

function mockConnectedWebsite() {
  getWebsiteMock.mockResolvedValue(website as any);
  mocks.findConnection.mockResolvedValue(connection);
  mocks.findConnectionUnique.mockResolvedValue(connection);
  mocks.decryptGscToken.mockReturnValue('decrypted-token');
  mocks.getGscOAuthConfig.mockReturnValue({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost/callback',
  });
  mocks.refreshGscAccessToken.mockResolvedValue('access-token');
  mocks.getGscSiteProperties.mockResolvedValue(properties);
}

async function getProperties() {
  return GET(new Request('http://localhost/api/websites/website-1/search-console/properties'), {
    params,
  });
}

async function selectProperty(propertyUrl: string) {
  return POST(
    new Request('http://localhost/api/websites/website-1/search-console/properties', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ propertyUrl }),
    }),
    { params },
  );
}

async function removeProperty() {
  return DELETE(
    new Request('http://localhost/api/websites/website-1/search-console/properties', {
      method: 'DELETE',
    }),
    { params },
  );
}

beforeEach(() => {
  vi.unstubAllEnvs();
  delete process.env.CLOUD_MODE;

  parseRequestMock.mockReset();
  canUpdateWebsiteMock.mockReset();
  getWebsiteMock.mockReset();

  mocks.decryptGscToken.mockReset();
  mocks.getGscOAuthConfig.mockReset();
  mocks.getGscSiteProperties.mockReset();
  mocks.refreshGscAccessToken.mockReset();
  mocks.findConnection.mockReset();
  mocks.findConnectionUnique.mockReset();
  mocks.findMapping.mockReset();
  mocks.upsertMapping.mockReset();
  mocks.deleteMappings.mockReset();

  mockAuth();
  canUpdateWebsiteMock.mockResolvedValue(true);
  mockConnectedWebsite();
});

// GET: list properties

test('GET returns Google properties and the selected property', async () => {
  mocks.findMapping.mockResolvedValue({
    connectionId: 'connection-1',
    propertyUrl: 'https://example.com/',
  });

  const response = await getProperties();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    googleEmail: 'user@example.com',
    properties,
    selectedProperty: 'https://example.com/',
  });

  expect(mocks.findConnectionUnique).toHaveBeenCalledWith({
    where: { id: 'connection-1' },
  });

  expect(mocks.findMapping).toHaveBeenCalledWith({
    where: { websiteId: 'website-1' },
    select: { connectionId: true, propertyUrl: true },
  });
});

test('GET returns null selection when mapping belongs to another connection', async () => {
  mocks.findMapping.mockResolvedValue({
    connectionId: 'another-connection',
    propertyUrl: 'https://old.example.com/',
  });

  const response = await getProperties();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body.selectedProperty).toBeNull();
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
    encryptedRefreshToken: 'previous-token',
  });

  const response = await getProperties();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    googleEmail: 'user@example.com',
    properties,
    selectedProperty: null,
  });
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1', teamId: null },
    orderBy: { updatedAt: 'desc' },
  });
  expect(mocks.decryptGscToken).toHaveBeenCalledWith('encrypted-token');
});

test('GET rejects cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');

  const response = await getProperties();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET returns parseRequest errors', async () => {
  const errorResponse = Response.json({ error: 'Unauthorized' }, { status: 401 });

  parseRequestMock.mockResolvedValue({
    error: () => errorResponse,
  } as any);

  const response = await getProperties();

  expect(response).toBe(errorResponse);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET rejects users without website update permission', async () => {
  canUpdateWebsiteMock.mockResolvedValue(false);

  const response = await getProperties();

  expect(response.status).toBe(401);
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('GET rejects websites without an owner', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: null,
  } as any);

  const response = await getProperties();

  expect(response.status).toBe(400);
  expect(mocks.findConnection).not.toHaveBeenCalled();
});

test('GET returns an error when no Google connection exists', async () => {
  mocks.findConnection.mockResolvedValue(null);

  const response = await getProperties();

  expect(response.status).toBe(400);
  expect(mocks.getGscSiteProperties).not.toHaveBeenCalled();
});

test('GET uses team ownership for team websites', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: 'team-1',
  } as any);

  mocks.findMapping.mockResolvedValue(null);

  await getProperties();

  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { teamId: 'team-1', userId: null },
    orderBy: { updatedAt: 'desc' },
  });
});

test('GET refreshes the token before retrieving properties', async () => {
  mocks.findMapping.mockResolvedValue(null);

  await getProperties();

  expect(mocks.decryptGscToken).toHaveBeenCalledWith('encrypted-token');
  expect(mocks.refreshGscAccessToken).toHaveBeenCalledWith('decrypted-token', expect.anything());
  expect(mocks.getGscSiteProperties).toHaveBeenCalledWith('access-token');
});

test('GET returns a server error when OAuth refresh fails', async () => {
  mocks.refreshGscAccessToken.mockRejectedValue(new Error('OAuth failure'));

  const response = await getProperties();

  expect(response.status).toBe(500);
});

// POST: select a property

test('POST saves a property accessible to the connected Google account', async () => {
  mockAuth({ propertyUrl: 'https://example.com/' });

  const response = await selectProperty('https://example.com/');
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    propertyUrl: 'https://example.com/',
    permissionLevel: 'siteOwner',
  });

  expect(mocks.upsertMapping).toHaveBeenCalledWith({
    where: { websiteId: 'website-1' },
    create: {
      websiteId: 'website-1',
      connectionId: 'connection-1',
      propertyUrl: 'https://example.com/',
    },
    update: {
      connectionId: 'connection-1',
      propertyUrl: 'https://example.com/',
    },
  });
});

test('POST accepts a domain property returned by Google', async () => {
  mockAuth({ propertyUrl: 'sc-domain:example.org' });

  const response = await selectProperty('sc-domain:example.org');
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body.propertyUrl).toBe('sc-domain:example.org');
  expect(body.permissionLevel).toBe('siteFullUser');
});

test('POST rejects a property not accessible to the connected account', async () => {
  mockAuth({ propertyUrl: 'https://unauthorized.example.com/' });

  const response = await selectProperty('https://unauthorized.example.com/');
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.message).toContain('not accessible');
  expect(mocks.upsertMapping).not.toHaveBeenCalled();
});

test('POST rejects cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');
  mockAuth({ propertyUrl: 'https://example.com/' });

  const response = await selectProperty('https://example.com/');

  expect(response.status).toBe(401);
  expect(mocks.upsertMapping).not.toHaveBeenCalled();
});

test('POST rejects users without website update permission', async () => {
  canUpdateWebsiteMock.mockResolvedValue(false);
  mockAuth({ propertyUrl: 'https://example.com/' });

  const response = await selectProperty('https://example.com/');

  expect(response.status).toBe(401);
  expect(mocks.upsertMapping).not.toHaveBeenCalled();
});

test('POST rejects requests without a valid property URL', async () => {
  mockAuth({ propertyUrl: '' });

  await selectProperty('');

  const schema = parseRequestMock.mock.calls.at(-1)?.[1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(schema.safeParse({ propertyUrl: '' }).success).toBe(false);
  expect(schema.safeParse({ propertyUrl: 'x'.repeat(2049) }).success).toBe(false);
  expect(schema.safeParse({ propertyUrl: 'https://example.com/' }).success).toBe(true);
});

test('POST returns an error when no connection exists', async () => {
  mockAuth({ propertyUrl: 'https://example.com/' });
  mocks.findConnection.mockResolvedValue(null);

  const response = await selectProperty('https://example.com/');

  expect(response.status).toBe(400);
  expect(mocks.upsertMapping).not.toHaveBeenCalled();
});

test('POST returns a server error when property retrieval fails', async () => {
  mockAuth({ propertyUrl: 'https://example.com/' });
  mocks.getGscSiteProperties.mockRejectedValue(new Error('Google API failure'));

  const response = await selectProperty('https://example.com/');

  expect(response.status).toBe(500);
  expect(mocks.upsertMapping).not.toHaveBeenCalled();
});

// DELETE: remove property mapping

test('DELETE removes the website property mapping', async () => {
  mocks.deleteMappings.mockResolvedValue({ count: 1 });

  const response = await removeProperty();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({ success: true, removed: true });
  expect(mocks.deleteMappings).toHaveBeenCalledWith({
    where: { websiteId: 'website-1' },
  });
});

test('DELETE succeeds when no property mapping exists', async () => {
  mocks.deleteMappings.mockResolvedValue({ count: 0 });

  const response = await removeProperty();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({ success: true, removed: false });
});

test('DELETE rejects cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');

  const response = await removeProperty();

  expect(response.status).toBe(401);
  expect(mocks.deleteMappings).not.toHaveBeenCalled();
});

test('DELETE rejects users without website update permission', async () => {
  canUpdateWebsiteMock.mockResolvedValue(false);

  const response = await removeProperty();

  expect(response.status).toBe(401);
  expect(mocks.deleteMappings).not.toHaveBeenCalled();
});

test('DELETE returns parseRequest errors', async () => {
  const errorResponse = Response.json({ error: 'Unauthorized' }, { status: 401 });

  parseRequestMock.mockResolvedValue({
    error: () => errorResponse,
  } as any);

  const response = await removeProperty();

  expect(response).toBe(errorResponse);
  expect(mocks.deleteMappings).not.toHaveBeenCalled();
});

test('DELETE returns a server error when mapping removal fails', async () => {
  mocks.deleteMappings.mockRejectedValue(new Error('Database failure'));

  const response = await removeProperty();

  expect(response.status).toBe(500);
});
