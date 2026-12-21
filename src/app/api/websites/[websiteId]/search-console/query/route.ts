import { z } from 'zod';
import { decryptGscToken } from '@/lib/google-search-console/crypto';
import { getGscOAuthConfig, refreshGscAccessToken } from '@/lib/google-search-console/oauth';
import { GscApiError, queryGscSearchAnalytics } from '@/lib/google-search-console/search-analytics';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, serverError, unauthorized } from '@/lib/response';
import { canViewWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';

const requestSchema = z
  .object({
    startDate: z.string().refine(value => {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, 'Enter a valid date in YYYY-MM-DD format.'),
    endDate: z.string().refine(value => {
      const date = new Date(`${value}T00:00:00.000Z`);

      return (
        /^\d{4}-\d{2}-\d{2}$/.test(value) &&
        Number.isFinite(date.getTime()) &&
        date.toISOString().slice(0, 10) === value
      );
    }, 'Enter a valid date in YYYY-MM-DD format.'),
    dimension: z.enum(['query', 'page', 'country', 'device', 'date']),
    limit: z.coerce.number().int().min(1).max(25_000).default(20),
    type: z
      .enum(['web', 'image', 'video', 'news', 'discover', 'googleNews', 'webMultimodal'])
      .default('web'),
  })
  .refine(value => value.startDate <= value.endDate, {
    path: ['endDate'],
    message: 'End date must be on or after start date.',
  })
  .refine(value => !(value.type === 'discover' && value.dimension === 'query'), {
    path: ['dimension'],
    message: 'The query dimension is not supported for Discover.',
  });

function gscError(code: string, message: string, status: number) {
  return Response.json({ error: { code, message, status } }, { status });
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  if (process.env.CLOUD_MODE) return unauthorized();

  const { auth, query, error } = await parseRequest(request, requestSchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canViewWebsite(auth, websiteId))) return unauthorized();

  try {
    const website = await getWebsite(websiteId);
    if (!website || (!website.userId && !website.teamId)) {
      return badRequest({ message: 'Website not found or has no owner.' });
    }

    const mapping = await prisma.client.gscWebsiteProperty.findUnique({
      where: { websiteId },
      include: { connection: true },
    });

    if (!mapping) {
      const owner = website.teamId
        ? { teamId: website.teamId }
        : website.userId
          ? { userId: website.userId }
          : null;

      if (!owner) {
        return { error: 'Website not found or has no owner.' } as const;
      }
      const connection = await prisma.client.gscConnection.findFirst({ where: owner });
      return connection
        ? gscError('property_not_set', 'Select a Search Console property for this website.', 400)
        : gscError(
            'not_connected',
            'Connect Google Search Console before viewing search performance.',
            400,
          );
    }

    const connection = mapping.connection;
    const connectionBelongsToWebsite = website.teamId
      ? connection.teamId === website.teamId
      : connection.userId === website.userId;

    if (!connectionBelongsToWebsite) {
      return gscError(
        'not_connected',
        'The Search Console connection no longer belongs to this website. Reconnect it.',
        400,
      );
    }

    if (
      !connection.scope.split(/\s+/).includes('https://www.googleapis.com/auth/webmasters.readonly')
    ) {
      return gscError(
        'authentication',
        'The Google connection does not have Search Console read access. Reconnect Google Search Console.',
        401,
      );
    }

    const config = getGscOAuthConfig();
    const refreshToken = decryptGscToken(connection.encryptedRefreshToken);
    let accessToken: string;

    try {
      accessToken = await refreshGscAccessToken(refreshToken, config);
    } catch (tokenError) {
      const message = tokenError instanceof Error ? tokenError.message : '';
      if (/invalid_grant|revoked|expired/i.test(message)) {
        return gscError(
          'authentication',
          'The Google authorization has expired or been revoked. Reconnect Google Search Console.',
          401,
        );
      }
      throw tokenError;
    }

    const rows = await queryGscSearchAnalytics({
      accessToken,
      propertyUrl: mapping.propertyUrl,
      startDate: query.startDate,
      endDate: query.endDate,
      dimension: query.dimension,
      type: query.type,
      limit: query.limit,
    });

    return json({ dimension: query.dimension, type: query.type, rows });
  } catch (error) {
    if (error instanceof GscApiError && error.status === 401) {
      return gscError(
        'authentication',
        'Google rejected the Search Console authorization. Reconnect your Google account.',
        401,
      );
    }
    if (error instanceof GscApiError && error.status === 403) {
      return gscError(
        'property_access',
        'The connected Google account no longer has permission to read this Search Console property.',
        403,
      );
    }
    return serverError(error);
  }
}
