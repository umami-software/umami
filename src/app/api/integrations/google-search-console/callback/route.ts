import { ROLES } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import {
  decryptGscToken,
  encryptGscToken,
  hashGscOAuthState,
} from '@/lib/google-search-console/crypto';
import {
  exchangeGscAuthorizationCode,
  GSC_OAUTH_COOKIE,
  GSC_READONLY_SCOPE,
  getGscGoogleAccount,
  getGscOAuthConfig,
  getGscOAuthCookiePath,
} from '@/lib/google-search-console/oauth';
import prisma from '@/lib/prisma';
import type { Auth } from '@/lib/types';
import { canUpdateWebsite } from '@/permissions';
import { getUser } from '@/queries/prisma/user';
import { getWebsite } from '@/queries/prisma/website';

function getCookie(request: Request, name: string) {
  const prefix = `${name}=`;
  const value = request.headers
    .get('cookie')
    ?.split(';')
    .map(part => part.trim())
    .find(part => part.startsWith(prefix))
    ?.slice(prefix.length);

  return value ? decodeURIComponent(value) : null;
}

function redirectToWebsiteSettings(request: Request, websiteId: string, status: string) {
  const basePath = process.env.basePath || '';
  const url = new URL(
    `${basePath}/websites/${encodeURIComponent(websiteId)}/settings`,
    request.url,
  );
  url.searchParams.set('gsc', status);

  const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  const headers = new Headers({
    Location: url.toString(),
    'Set-Cookie': `${GSC_OAUTH_COOKIE}=; HttpOnly; SameSite=Lax; Path=${getGscOAuthCookiePath()}; Max-Age=0${secure}`,
  });

  // Response.redirect() can return a response with immutable headers in the
  // Next.js runtime. Construct the redirect response with its headers instead.
  return new Response(null, { status: 303, headers });
}

function callbackError(message: string) {
  return Response.json({ error: { code: 'gsc-error-oauth-callback', message } }, { status: 400 });
}

export async function GET(request: Request) {
  if (process.env.CLOUD_MODE) {
    return callbackError(
      'This native Google Search Console callback is available in self-hosted mode only.',
    );
  }

  const url = new URL(request.url);
  const state = url.searchParams.get('state');
  const cookieState = getCookie(request, GSC_OAUTH_COOKIE);
  const code = url.searchParams.get('code');
  const googleError = url.searchParams.get('error');

  if (!state || !cookieState || state !== cookieState) {
    return callbackError('OAuth state validation failed. Start the Google connection again.');
  }

  const stateHash = hashGscOAuthState(state);
  const now = new Date();
  const savedState = await prisma.client.gscOAuthState.findUnique({
    where: { stateHash },
  });

  if (!savedState || savedState.expiresAt <= now) {
    return callbackError('The Google authorization request expired. Start the connection again.');
  }

  // Consume the one-time state before exchanging the code, preventing callback replay.
  const consumed = await prisma.client.gscOAuthState.deleteMany({
    where: { id: savedState.id, stateHash, expiresAt: { gt: now } },
  });

  if (consumed.count !== 1) {
    return callbackError('This Google authorization request has already been used.');
  }

  if (googleError) {
    return redirectToWebsiteSettings(request, savedState.websiteId, 'cancelled');
  }

  if (!code) {
    return redirectToWebsiteSettings(request, savedState.websiteId, 'error');
  }

  try {
    const user = await getUser(savedState.userId);
    const website = await getWebsite(savedState.websiteId);

    if (!user || !website) {
      return redirectToWebsiteSettings(request, savedState.websiteId, 'access-denied');
    }

    const auth = {
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        isAdmin: user.role === ROLES.admin,
      },
    } as Auth;

    if (!(await canUpdateWebsite(auth, website.id))) {
      return redirectToWebsiteSettings(request, savedState.websiteId, 'access-denied');
    }

    const config = getGscOAuthConfig();
    const tokens = await exchangeGscAuthorizationCode(code, config);
    if (!tokens.access_token) {
      throw new Error('Google did not return an access token.');
    }

    const googleEmail = await getGscGoogleAccount(tokens.access_token);

    if (!website.teamId && !website.userId) {
      throw new Error('Unable to determine the website owner.');
    }

    const owner = website.teamId
      ? { teamId: website.teamId, userId: null }
      : website.userId
        ? { userId: website.userId, teamId: null }
        : null;

    if (!owner) {
      throw new Error('Unable to determine the website owner.');
    }

    const existing = await prisma.client.gscConnection.findFirst({
      where: { ...owner, googleEmail },
    });
    // Google normally returns granted scopes in the token response. The callback
    // query parameter is also supplied by Google and is a safe fallback when the
    // token response omits the scope field.
    const scope = url.searchParams.get('scope') || tokens.scope || '';
    const grantedScopes = new Set(scope.split(/\s+/).filter(Boolean));

    if (!grantedScopes.has(GSC_READONLY_SCOPE)) {
      return redirectToWebsiteSettings(request, savedState.websiteId, 'missing-scope');
    }

    // Do not reuse a previously stored refresh token unless its saved grant
    // already includes the Search Console read-only scope.
    const existingHasGscScope = existing?.scope.split(/\s+/).includes(GSC_READONLY_SCOPE);
    const refreshToken = tokens.refresh_token
      ? encryptGscToken(tokens.refresh_token)
      : existingHasGscScope
        ? existing?.encryptedRefreshToken
        : undefined;

    if (!refreshToken) {
      return redirectToWebsiteSettings(request, savedState.websiteId, 'refresh-token-required');
    }

    // Confirm that an existing encrypted token is still decryptable before retaining it.
    if (!tokens.refresh_token && existing?.encryptedRefreshToken) {
      decryptGscToken(existing.encryptedRefreshToken);
    }

    if (existing) {
      await prisma.client.gscConnection.update({
        where: { id: existing.id },
        data: { encryptedRefreshToken: refreshToken, scope },
      });
    } else {
      await prisma.client.gscConnection.create({
        data: {
          id: uuid(),
          userId: website.teamId ? null : website.userId,
          teamId: website.teamId,
          googleEmail,
          encryptedRefreshToken: refreshToken,
          scope,
        },
      });
    }

    return redirectToWebsiteSettings(request, savedState.websiteId, 'connected');
  } catch (error) {
    // Do not put provider responses, authorization codes, or tokens into the redirect URL.
    // The server log contains the exception for local debugging.
    // eslint-disable-next-line no-console
    console.error('Google Search Console OAuth callback failed:', error);
    return redirectToWebsiteSettings(request, savedState.websiteId, 'error');
  }
}
