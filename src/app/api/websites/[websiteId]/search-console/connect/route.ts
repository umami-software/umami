import { uuid } from '@/lib/crypto';
import {
  generateGscOAuthState,
  getGscEncryptionConfigurationError,
  hashGscOAuthState,
  isGscEncryptionConfigured,
} from '@/lib/google-search-console/crypto';
import {
  buildGscAuthorizationUrl,
  GSC_OAUTH_COOKIE,
  GSC_OAUTH_STATE_TTL_SECONDS,
  getGscOAuthConfig,
  getGscOAuthCookiePath,
} from '@/lib/google-search-console/oauth';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, serverError, serviceUnavailable, unauthorized } from '@/lib/response';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  if (process.env.CLOUD_MODE) {
    return unauthorized();
  }

  const { auth, error } = await parseRequest(request);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canUpdateWebsite(auth, websiteId))) {
    return unauthorized();
  }

  const website = await getWebsite(websiteId);

  if (!website || (!website.userId && !website.teamId)) {
    return badRequest({ message: 'Website not found or has no owner.' });
  }

  if (!isGscEncryptionConfigured()) {
    return serviceUnavailable(getGscEncryptionConfigurationError());
  }

  let config;

  try {
    config = getGscOAuthConfig();
  } catch (e) {
    return serviceUnavailable({
      code: 'gsc-error-oauth-not-configured',
      message: e instanceof Error ? e.message : 'Google OAuth is not configured.',
    });
  }

  try {
    const state = generateGscOAuthState();
    const now = new Date();

    await prisma.client.gscOAuthState.deleteMany({ where: { expiresAt: { lte: now } } });
    await prisma.client.gscOAuthState.create({
      data: {
        id: uuid(),
        stateHash: hashGscOAuthState(state),
        userId: auth.user.id,
        websiteId,
        expiresAt: new Date(now.getTime() + GSC_OAUTH_STATE_TTL_SECONDS * 1000),
      },
    });

    const response = json({ authorizationUrl: buildGscAuthorizationUrl(config, state) });
    const secure = new URL(request.url).protocol === 'https:' ? '; Secure' : '';

    response.headers.append(
      'Set-Cookie',
      `${GSC_OAUTH_COOKIE}=${encodeURIComponent(state)}; HttpOnly; SameSite=Lax; Path=${getGscOAuthCookiePath()}; Max-Age=${GSC_OAUTH_STATE_TTL_SECONDS}${secure}`,
    );

    return response;
  } catch (e) {
    return serverError(e);
  }
}
