import { beforeEach, expect, test, vi } from 'vitest';
import {
    buildGscAuthorizationUrl,
    exchangeGscAuthorizationCode,
    getGscGoogleAccount,
    getGscOAuthConfig,
    getGscOAuthCookiePath,
    getGscSiteProperties,
    GSC_IDENTITY_SCOPES,
    GSC_OAUTH_COOKIE,
    GSC_OAUTH_STATE_TTL_SECONDS,
    GSC_READONLY_SCOPE,
    refreshGscAccessToken,
} from './oauth';

const config = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    redirectUri: 'http://localhost:3000/api/integrations/google-search-console/callback',
};

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200) {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

beforeEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

test('exports the expected OAuth constants', () => {
    expect(GSC_READONLY_SCOPE).toBe(
        'https://www.googleapis.com/auth/webmasters.readonly',
    );
    expect(GSC_IDENTITY_SCOPES).toEqual(['openid', 'email']);
    expect(GSC_OAUTH_COOKIE).toBe('gsc_oauth_state');
    expect(GSC_OAUTH_STATE_TTL_SECONDS).toBe(600);
});

test('builds OAuth configuration from environment variables', () => {
    vi.stubEnv('GSC_CLIENT_ID', config.clientId);
    vi.stubEnv('GSC_CLIENT_SECRET', config.clientSecret);
    vi.stubEnv('GSC_REDIRECT_URI', config.redirectUri);

    expect(getGscOAuthConfig()).toEqual(config);
});

test.each([
    ['GSC_CLIENT_ID', '', 'GSC_CLIENT_ID'],
    ['GSC_CLIENT_SECRET', '', 'GSC_CLIENT_SECRET'],
    ['GSC_REDIRECT_URI', '', 'GSC_REDIRECT_URI'],
])('rejects missing OAuth configuration: %s', (variable, value, expected) => {
    vi.stubEnv('GSC_CLIENT_ID', config.clientId);
    vi.stubEnv('GSC_CLIENT_SECRET', config.clientSecret);
    vi.stubEnv('GSC_REDIRECT_URI', config.redirectUri);
    vi.stubEnv(variable, value);

    expect(() => getGscOAuthConfig()).toThrow(expected);
});

test('rejects an invalid redirect URL', () => {
    vi.stubEnv('GSC_CLIENT_ID', config.clientId);
    vi.stubEnv('GSC_CLIENT_SECRET', config.clientSecret);
    vi.stubEnv('GSC_REDIRECT_URI', 'not-a-url');

    expect(() => getGscOAuthConfig()).toThrow(
        'GSC_REDIRECT_URI must be a valid absolute URL.',
    );
});

test.each([
    'http://example.com/callback',
    'ftp://localhost/callback',
])('rejects an insecure or unsupported redirect URL: %s', redirectUri => {
    vi.stubEnv('GSC_CLIENT_ID', config.clientId);
    vi.stubEnv('GSC_CLIENT_SECRET', config.clientSecret);
    vi.stubEnv('GSC_REDIRECT_URI', redirectUri);

    expect(() => getGscOAuthConfig()).toThrow(
        'GSC_REDIRECT_URI must use HTTPS, except for localhost development.',
    );
});

test.each([
    'http://localhost:3000/callback',
    'http://127.0.0.1:3000/callback',
    'https://example.com/callback',
])('accepts a supported redirect URL: %s', redirectUri => {
    vi.stubEnv('GSC_CLIENT_ID', config.clientId);
    vi.stubEnv('GSC_CLIENT_SECRET', config.clientSecret);
    vi.stubEnv('GSC_REDIRECT_URI', redirectUri);

    expect(getGscOAuthConfig().redirectUri).toBe(new URL(redirectUri).toString());
});

test('builds the Google authorization URL with required security parameters', () => {
    const state = 'random-oauth-state';

    const result = new URL(buildGscAuthorizationUrl(config, state));

    expect(result.origin).toBe('https://accounts.google.com');
    expect(result.pathname).toBe('/o/oauth2/v2/auth');
    expect(result.searchParams.get('client_id')).toBe(config.clientId);
    expect(result.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(result.searchParams.get('response_type')).toBe('code');
    expect(result.searchParams.get('state')).toBe(state);
    expect(result.searchParams.get('access_type')).toBe('offline');
    expect(result.searchParams.get('include_granted_scopes')).toBe('true');
    expect(result.searchParams.get('prompt')).toBe('consent select_account');

    expect(result.searchParams.get('scope')?.split(' ')).toEqual([
        ...GSC_IDENTITY_SCOPES,
        GSC_READONLY_SCOPE,
    ]);
});

test('uses the callback URL path for the OAuth cookie', () => {
    vi.stubEnv('GSC_REDIRECT_URI', config.redirectUri);

    expect(getGscOAuthCookiePath()).toBe(
        '/api/integrations/google-search-console/callback',
    );
});

test('uses the fallback callback path when the redirect URL is invalid', () => {
    vi.stubEnv('GSC_REDIRECT_URI', 'invalid-url');

    expect(getGscOAuthCookiePath()).toBe(
        '/api/integrations/google-search-console/callback',
    );
});

test('exchanges an authorization code for Google tokens', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            access_token: 'access-token',
            refresh_token: 'refresh-token',
            expires_in: 3600,
            scope: GSC_READONLY_SCOPE,
            token_type: 'Bearer',
        }),
    );

    const result = await exchangeGscAuthorizationCode('authorization-code', config);

    expect(result).toMatchObject({
        access_token: 'access-token',
        refresh_token: 'refresh-token',
        expires_in: 3600,
    });

    expect(fetchMock).toHaveBeenCalledWith(
        'https://oauth2.googleapis.com/token',
        expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }),
    );

    const request = fetchMock.mock.calls[0][1]!;
    const body = request.body as URLSearchParams;

    expect(body.get('code')).toBe('authorization-code');
    expect(body.get('client_id')).toBe(config.clientId);
    expect(body.get('client_secret')).toBe(config.clientSecret);
    expect(body.get('redirect_uri')).toBe(config.redirectUri);
    expect(body.get('grant_type')).toBe('authorization_code');
});

test('rejects an authorization-code exchange when Google returns an error', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({ error: 'invalid_grant' }, 400),
    );

    await expect(
        exchangeGscAuthorizationCode('invalid-code', config),
    ).rejects.toThrow('Google token exchange failed: invalid_grant');
});

test('rejects an authorization-code exchange without an access token', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ refresh_token: 'refresh-token' }));

    await expect(
        exchangeGscAuthorizationCode('authorization-code', config),
    ).rejects.toThrow('Google did not return an access token.');
});

test('retrieves and normalizes a verified Google account email', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            email: 'USER@EXAMPLE.COM',
            email_verified: true,
        }),
    );

    await expect(getGscGoogleAccount('access-token')).resolves.toBe(
        'user@example.com',
    );

    expect(fetchMock).toHaveBeenCalledWith(
        'https://openidconnect.googleapis.com/v1/userinfo',
        expect.objectContaining({
            headers: { Authorization: 'Bearer access-token' },
        }),
    );
});

test('rejects an unverified Google account email', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            email: 'user@example.com',
            email_verified: false,
        }),
    );

    await expect(getGscGoogleAccount('access-token')).rejects.toThrow(
        'Google did not return a verified email address for this account.',
    );
});

test('rejects a Google account response without an email', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({ email_verified: true }),
    );

    await expect(getGscGoogleAccount('access-token')).rejects.toThrow(
        'Google did not return a verified email address for this account.',
    );
});

test('refreshes an access token using the stored refresh token', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({ access_token: 'new-access-token', expires_in: 3600 }),
    );

    await expect(
        refreshGscAccessToken('stored-refresh-token', config),
    ).resolves.toBe('new-access-token');

    expect(fetchMock).toHaveBeenCalledWith(
        'https://oauth2.googleapis.com/token',
        expect.objectContaining({
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        }),
    );

    const request = fetchMock.mock.calls[0][1]!;
    const body = request.body as URLSearchParams;

    expect(body.get('refresh_token')).toBe('stored-refresh-token');
    expect(body.get('client_id')).toBe(config.clientId);
    expect(body.get('client_secret')).toBe(config.clientSecret);
    expect(body.get('grant_type')).toBe('refresh_token');
});

test('rejects a refresh request when Google returns an error', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({ error: 'invalid_grant' }, 400),
    );

    await expect(
        refreshGscAccessToken('revoked-refresh-token', config),
    ).rejects.toThrow('Google access-token refresh failed: invalid_grant');
});

test('rejects a refresh response without an access token', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ expires_in: 3600 }));

    await expect(
        refreshGscAccessToken('refresh-token', config),
    ).rejects.toThrow(
        'Google did not return an access token when refreshing the connection.',
    );
});

test('lists, filters, and sorts Search Console properties', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({
            siteEntry: [
                { siteUrl: 'https://z.example.com/', permissionLevel: 'siteOwner' },
                { siteUrl: 'https://a.example.com/', permissionLevel: 'siteFullUser' },
                { siteUrl: '', permissionLevel: 'siteOwner' },
                { siteUrl: 'https://missing-permission.example.com/' },
                {},
            ],
        }),
    );

    await expect(getGscSiteProperties('access-token')).resolves.toEqual([
        {
            siteUrl: 'https://a.example.com/',
            permissionLevel: 'siteFullUser',
        },
        {
            siteUrl: 'https://z.example.com/',
            permissionLevel: 'siteOwner',
        },
    ]);

    expect(fetchMock).toHaveBeenCalledWith(
        'https://www.googleapis.com/webmasters/v3/sites',
        expect.objectContaining({
            headers: { Authorization: 'Bearer access-token' },
        }),
    );
});

test('returns an empty property list when Google has no properties', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}));

    await expect(getGscSiteProperties('access-token')).resolves.toEqual([]);
});

test('rejects property listing when Google returns an error', async () => {
    fetchMock.mockResolvedValue(
        jsonResponse({ error: { message: 'Permission denied' } }, 403),
    );

    await expect(getGscSiteProperties('access-token')).rejects.toThrow(
        'Could not list Search Console properties: Permission denied',
    );
});
