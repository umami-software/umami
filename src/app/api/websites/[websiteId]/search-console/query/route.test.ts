import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';
import { GET } from './route';

const mocks = vi.hoisted(() => ({
  decryptGscToken: vi.fn(),
  getGscOAuthConfig: vi.fn(),
  refreshGscAccessToken: vi.fn(),
  queryGscSearchAnalytics: vi.fn(),
  findProperty: vi.fn(),
  findConnection: vi.fn(),
  getWebsite: vi.fn(),
  canViewWebsite: vi.fn(),
  parseRequest: vi.fn(),
}));

vi.mock('@/lib/request', () => ({
  parseRequest: mocks.parseRequest,
}));

vi.mock('@/permissions', () => ({
  canViewWebsite: mocks.canViewWebsite,
}));

vi.mock('@/queries/prisma', () => ({
  getWebsite: mocks.getWebsite,
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      gscWebsiteProperty: {
        findUnique: mocks.findProperty,
      },
      gscConnection: {
        findFirst: mocks.findConnection,
      },
    },
  },
}));

vi.mock('@/lib/google-search-console/crypto', () => ({
  decryptGscToken: mocks.decryptGscToken,
}));

vi.mock('@/lib/google-search-console/oauth', () => ({
  getGscOAuthConfig: mocks.getGscOAuthConfig,
  refreshGscAccessToken: mocks.refreshGscAccessToken,
}));

vi.mock('@/lib/google-search-console/search-analytics', () => ({
  queryGscSearchAnalytics: mocks.queryGscSearchAnalytics,
  GscApiError: class GscApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
      super(message);
      this.name = 'GscApiError';
      this.status = status;
    }
  },
}));

import { GscApiError } from '@/lib/google-search-console/search-analytics';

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
  scope: 'openid email https://www.googleapis.com/auth/webmasters.readonly',
  encryptedRefreshToken: 'encrypted-refresh-token',
};

const mapping = {
  websiteId: 'website-1',
  propertyUrl: 'https://example.com/',
  connection,
};

const rows = [
  {
    key: 'example search',
    clicks: 12,
    impressions: 100,
    ctr: 0.12,
    position: 3.5,
  },
];

const validQuery = {
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  dimension: 'query',
  limit: 20,
  type: 'web',
};

const parseRequestMock = vi.mocked(parseRequest);
const canViewWebsiteMock = vi.mocked(canViewWebsite);
const getWebsiteMock = vi.mocked(getWebsite);

function mockRequest(query = validQuery) {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    query,
    error: undefined,
  } as any);
}

function mockConnectedWebsite() {
  getWebsiteMock.mockResolvedValue(website as any);
  mocks.findProperty.mockResolvedValue(mapping);
  mocks.decryptGscToken.mockReturnValue('decrypted-refresh-token');
  mocks.getGscOAuthConfig.mockReturnValue({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    redirectUri: 'http://localhost/callback',
  });
  mocks.refreshGscAccessToken.mockResolvedValue('access-token');
  mocks.queryGscSearchAnalytics.mockResolvedValue(rows);
}

async function getSearchConsole() {
  return GET(new Request('http://localhost/api/websites/website-1/search-console/query'), {
    params,
  });
}

beforeEach(() => {
  vi.unstubAllEnvs();
  delete process.env.CLOUD_MODE;

  parseRequestMock.mockReset();
  canViewWebsiteMock.mockReset();
  getWebsiteMock.mockReset();

  mocks.decryptGscToken.mockReset();
  mocks.getGscOAuthConfig.mockReset();
  mocks.refreshGscAccessToken.mockReset();
  mocks.queryGscSearchAnalytics.mockReset();
  mocks.findProperty.mockReset();
  mocks.findConnection.mockReset();

  mockRequest();
  canViewWebsiteMock.mockResolvedValue(true);
  mockConnectedWebsite();
});

// Request handling and authorization

test('rejects requests in cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');

  const response = await getSearchConsole();

  expect(response.status).toBe(401);
  expect(parseRequestMock).not.toHaveBeenCalled();
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('returns the parseRequest error without querying website data', async () => {
  const errorResponse = Response.json({ error: 'Invalid request' }, { status: 400 });

  parseRequestMock.mockResolvedValue({
    error: () => errorResponse,
  } as any);

  const response = await getSearchConsole();

  expect(response).toBe(errorResponse);
  expect(canViewWebsiteMock).not.toHaveBeenCalled();
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('rejects users without website view permission', async () => {
  canViewWebsiteMock.mockResolvedValue(false);

  const response = await getSearchConsole();

  expect(response.status).toBe(401);
  expect(canViewWebsiteMock).toHaveBeenCalledWith({ user: { id: 'user-1' } }, 'website-1');
  expect(getWebsiteMock).not.toHaveBeenCalled();
});

test('returns an error when the website does not exist', async () => {
  getWebsiteMock.mockResolvedValue(null);

  const response = await getSearchConsole();

  expect(response.status).toBe(400);
  expect(mocks.findProperty).not.toHaveBeenCalled();
});

test('returns an error when the website has no owner', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: null,
  } as any);

  const response = await getSearchConsole();

  expect(response.status).toBe(400);
  expect(mocks.findProperty).not.toHaveBeenCalled();
});

// Connection and property handling

test('returns not_connected when no property mapping or connection exists', async () => {
  mocks.findProperty.mockResolvedValue(null);
  mocks.findConnection.mockResolvedValue(null);

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.code).toBe('not_connected');
  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { userId: 'user-1', teamId: null },
  });
});

test('returns property_not_set when a connection exists but no property is selected', async () => {
  mocks.findProperty.mockResolvedValue(null);
  mocks.findConnection.mockResolvedValue(connection);

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.code).toBe('property_not_set');
});

test('looks up the connection by team ownership for team websites', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: 'team-1',
  } as any);
  mocks.findProperty.mockResolvedValue(null);
  mocks.findConnection.mockResolvedValue(null);

  await getSearchConsole();

  expect(mocks.findConnection).toHaveBeenCalledWith({
    where: { teamId: 'team-1', userId: null },
  });
});

test('rejects a connection that does not belong to the website owner', async () => {
  mocks.findProperty.mockResolvedValue({
    ...mapping,
    connection: {
      ...connection,
      userId: 'another-user',
    },
  });

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.code).toBe('not_connected');
  expect(mocks.decryptGscToken).not.toHaveBeenCalled();
  expect(mocks.queryGscSearchAnalytics).not.toHaveBeenCalled();
});

test('validates team ownership of a mapped connection', async () => {
  getWebsiteMock.mockResolvedValue({
    id: 'website-1',
    userId: null,
    teamId: 'team-1',
  } as any);

  mocks.findProperty.mockResolvedValue({
    ...mapping,
    connection: {
      ...connection,
      userId: null,
      teamId: 'another-team',
    },
  });

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(400);
  expect(body.error.code).toBe('not_connected');
  expect(mocks.decryptGscToken).not.toHaveBeenCalled();
});

test('rejects connections without the Search Console read-only scope', async () => {
  mocks.findProperty.mockResolvedValue({
    ...mapping,
    connection: {
      ...connection,
      scope: 'openid email',
    },
  });

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(401);
  expect(body.error.code).toBe('authentication');
  expect(mocks.decryptGscToken).not.toHaveBeenCalled();
});

// OAuth token handling

test('decrypts the refresh token and refreshes the access token', async () => {
  await getSearchConsole();

  expect(mocks.decryptGscToken).toHaveBeenCalledWith('encrypted-refresh-token');
  expect(mocks.getGscOAuthConfig).toHaveBeenCalled();
  expect(mocks.refreshGscAccessToken).toHaveBeenCalledWith(
    'decrypted-refresh-token',
    expect.anything(),
  );
});

test('returns authentication when the Google refresh token is revoked', async () => {
  mocks.refreshGscAccessToken.mockRejectedValue(new Error('invalid_grant: Token has been revoked'));

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(401);
  expect(body.error.code).toBe('authentication');
  expect(mocks.queryGscSearchAnalytics).not.toHaveBeenCalled();
});

test('returns authentication when the refresh token has expired', async () => {
  mocks.refreshGscAccessToken.mockRejectedValue(new Error('Refresh token expired'));

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(401);
  expect(body.error.code).toBe('authentication');
});

test('returns a server error when token decryption fails', async () => {
  mocks.decryptGscToken.mockImplementation(() => {
    throw new Error('Decryption failed');
  });

  const response = await getSearchConsole();

  expect(response.status).toBe(500);
  expect(mocks.refreshGscAccessToken).not.toHaveBeenCalled();
});

test('returns a server error for an unexpected token refresh failure', async () => {
  mocks.refreshGscAccessToken.mockRejectedValue(new Error('Temporary OAuth provider failure'));

  const response = await getSearchConsole();

  expect(response.status).toBe(500);
  expect(mocks.queryGscSearchAnalytics).not.toHaveBeenCalled();
});

// Google Search Analytics API

test('queries Google Search Analytics and returns the results', async () => {
  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body).toEqual({
    dimension: 'query',
    type: 'web',
    rows,
  });

  expect(mocks.queryGscSearchAnalytics).toHaveBeenCalledWith({
    accessToken: 'access-token',
    propertyUrl: 'https://example.com/',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    dimension: 'query',
    type: 'web',
    limit: 20,
  });
});

test('forwards the selected dimension, search type, and limit', async () => {
  mockRequest({
    ...validQuery,
    dimension: 'page',
    type: 'image',
    limit: 100,
  });

  await getSearchConsole();

  expect(mocks.queryGscSearchAnalytics).toHaveBeenCalledWith(
    expect.objectContaining({
      dimension: 'page',
      type: 'image',
      limit: 100,
    }),
  );
});

test('returns empty results when Google returns no rows', async () => {
  mocks.queryGscSearchAnalytics.mockResolvedValue([]);

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(200);
  expect(body.rows).toEqual([]);
});

test('maps Google API 401 errors to authentication errors', async () => {
  mocks.queryGscSearchAnalytics.mockRejectedValue(new GscApiError('Unauthorized', 401));

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(401);
  expect(body.error.code).toBe('authentication');
});

test('maps Google API 403 errors to property access errors', async () => {
  mocks.queryGscSearchAnalytics.mockRejectedValue(new GscApiError('Forbidden', 403));

  const response = await getSearchConsole();
  const body = await response.json();

  expect(response.status).toBe(403);
  expect(body.error.code).toBe('property_access');
});

test('returns a server error for unexpected Google API failures', async () => {
  mocks.queryGscSearchAnalytics.mockRejectedValue(new GscApiError('Internal error', 500));

  const response = await getSearchConsole();

  expect(response.status).toBe(500);
});

// Request schema validation

test('accepts valid query parameters', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => {
      success: boolean;
      data?: Record<string, unknown>;
    };
  };

  const result = schema.safeParse(validQuery);

  expect(result.success).toBe(true);
  expect(result.data).toEqual(validQuery);
});

test('defaults the limit to 20 and search type to web', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => {
      success: boolean;
      data?: Record<string, unknown>;
    };
  };

  const result = schema.safeParse({
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    dimension: 'query',
  });

  expect(result.success).toBe(true);
  expect(result.data?.limit).toBe(20);
  expect(result.data?.type).toBe('web');
});

test('rejects malformed dates', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      startDate: '2026/11/01',
    }).success,
  ).toBe(false);

  expect(
    schema.safeParse({
      ...validQuery,
      endDate: 'not-a-date',
    }).success,
  ).toBe(false);
});

test('rejects a start date later than the end date', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      startDate: '2026-12-01',
      endDate: '2026-11-01',
    }).success,
  ).toBe(false);
});

test('rejects unsupported dimensions', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      dimension: 'browser',
    }).success,
  ).toBe(false);
});

test('rejects unsupported search types', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      type: 'shopping',
    }).success,
  ).toBe(false);
});

test('rejects limits outside the allowed range', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      limit: 0,
    }).success,
  ).toBe(false);

  expect(
    schema.safeParse({
      ...validQuery,
      limit: 25_001,
    }).success,
  ).toBe(false);
});

test('rejects non-integer limits', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      limit: 10.5,
    }).success,
  ).toBe(false);
});

test('rejects impossible calendar dates', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      startDate: '2026-02-31',
    }).success,
  ).toBe(false);

  expect(
    schema.safeParse({
      ...validQuery,
      endDate: '2026-13-01',
    }).success,
  ).toBe(false);
});

test('rejects query dimension for Discover search type', async () => {
  await getSearchConsole();

  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({
      ...validQuery,
      dimension: 'query',
      type: 'discover',
    }).success,
  ).toBe(false);

  expect(
    schema.safeParse({
      ...validQuery,
      dimension: 'page',
      type: 'discover',
    }).success,
  ).toBe(true);
});
