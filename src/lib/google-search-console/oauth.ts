export const GSC_READONLY_SCOPE = 'https://www.googleapis.com/auth/webmasters.readonly';
export const GSC_IDENTITY_SCOPES = ['openid', 'email'] as const;
export const GSC_OAUTH_COOKIE = 'gsc_oauth_state';
export const GSC_OAUTH_STATE_TTL_SECONDS = 10 * 60;

export function getGscOAuthCookiePath() {
  try {
    return new URL(process.env.GSC_REDIRECT_URI || '').pathname;
  } catch {
    return '/api/integrations/google-search-console/callback';
  }
}

export interface GscOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGscOAuthConfig(): GscOAuthConfig {
  const { GSC_CLIENT_ID, GSC_CLIENT_SECRET, GSC_REDIRECT_URI } = process.env;

  if (!GSC_CLIENT_ID || !GSC_CLIENT_SECRET || !GSC_REDIRECT_URI) {
    throw new Error(
      'GSC OAuth is not configured. Set GSC_CLIENT_ID, GSC_CLIENT_SECRET, and GSC_REDIRECT_URI.',
    );
  }

  let redirectUrl: URL;

  try {
    redirectUrl = new URL(GSC_REDIRECT_URI);
  } catch {
    throw new Error('GSC_REDIRECT_URI must be a valid absolute URL.');
  }

  if (
    redirectUrl.protocol !== 'https:' &&
    !(redirectUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(redirectUrl.hostname))
  ) {
    throw new Error('GSC_REDIRECT_URI must use HTTPS, except for localhost development.');
  }

  return {
    clientId: GSC_CLIENT_ID,
    clientSecret: GSC_CLIENT_SECRET,
    redirectUri: redirectUrl.toString(),
  };
}

export function buildGscAuthorizationUrl(config: GscOAuthConfig, state: string) {
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');

  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: [...GSC_IDENTITY_SCOPES, GSC_READONLY_SCOPE].join(' '),
    access_type: 'offline',
    include_granted_scopes: 'true',
    prompt: 'consent select_account',
    state,
  }).toString();

  return url.toString();
}

interface GoogleTokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  scope?: string;
  token_type?: string;
  error?: string;
  error_description?: string;
}

interface GoogleUserInfo {
  email?: string;
  email_verified?: boolean;
}

async function readGoogleError(response: Response, fallback: string) {
  const body = (await response.json().catch(() => ({}))) as {
    error?: string | { message?: string };
    error_description?: string;
  };
  const detail =
    typeof body.error === 'string' ? body.error : body.error?.message || body.error_description;

  return detail ? `${fallback}: ${detail}` : fallback;
}

export async function exchangeGscAuthorizationCode(code: string, config: GscOAuthConfig) {
  const body = new URLSearchParams({
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: 'authorization_code',
  });

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(await readGoogleError(response, 'Google token exchange failed'));
  }

  const tokens = (await response.json()) as GoogleTokenResponse;

  if (!tokens.access_token) {
    throw new Error('Google did not return an access token.');
  }

  return tokens;
}

export async function getGscGoogleAccount(accessToken: string) {
  const response = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(await readGoogleError(response, 'Could not retrieve the Google account identity'));
  }

  const user = (await response.json()) as GoogleUserInfo;

  if (!user.email || user.email_verified !== true) {
    throw new Error('Google did not return a verified email address for this account.');
  }

  return user.email.toLowerCase();
}



export interface GscSiteProperty {
  siteUrl: string;
  permissionLevel: string;
}

/** Exchanges a stored refresh token for a short-lived Google access token. */
export async function refreshGscAccessToken(refreshToken: string, config: GscOAuthConfig) {
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(await readGoogleError(response, 'Google access-token refresh failed'));
  }

  const tokens = (await response.json()) as GoogleTokenResponse;
  if (!tokens.access_token) {
    throw new Error('Google did not return an access token when refreshing the connection.');
  }

  return tokens.access_token;
}

/** Lists Search Console properties visible to the connected Google account. */
export async function getGscSiteProperties(accessToken: string): Promise<GscSiteProperty[]> {
  const response = await fetch('https://www.googleapis.com/webmasters/v3/sites', {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    throw new Error(await readGoogleError(response, 'Could not list Search Console properties'));
  }

  const result = (await response.json()) as {
    siteEntry?: Array<{ siteUrl?: string; permissionLevel?: string }>;
  };

  return (result.siteEntry || [])
    .filter((item): item is { siteUrl: string; permissionLevel: string } =>
      !!item.siteUrl && !!item.permissionLevel,
    )
    .map(({ siteUrl, permissionLevel }) => ({ siteUrl, permissionLevel }))
    .sort((a, b) => a.siteUrl.localeCompare(b.siteUrl));
}
