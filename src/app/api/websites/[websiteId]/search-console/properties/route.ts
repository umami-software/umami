import { isGscConnectionOwnedByWebsite } from '@/lib/google-search-console/connection-owner';
import { decryptGscToken } from '@/lib/google-search-console/crypto';
import {
  getGscOAuthConfig,
  getGscSiteProperties,
  refreshGscAccessToken,
} from '@/lib/google-search-console/oauth';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, serverError, unauthorized } from '@/lib/response';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';
import { searchConsolePropertySelectionSchema } from '../schema';

async function getWebsiteConnection(websiteId: string) {
  const website = await getWebsite(websiteId);
  if (!website || (!website.userId && !website.teamId)) {
    return { error: 'Website not found or has no owner.' } as const;
  }

  const mapping = await prisma.client.gscWebsiteProperty.findUnique({
    where: { websiteId },
    select: { connectionId: true },
  });

  const mappedConnection = mapping
    ? await prisma.client.gscConnection.findUnique({
      where: { id: mapping.connectionId },
    })
    : null;

  let connection =
    mappedConnection && isGscConnectionOwnedByWebsite(mappedConnection, website)
      ? mappedConnection
      : null;

  if (!connection) {
    const owner = website.teamId
      ? { teamId: website.teamId, userId: null }
      : website.userId
        ? { userId: website.userId, teamId: null }
        : null;

    if (!owner) {
      return { error: 'Website not found or has no owner.' } as const;
    }
    connection = await prisma.client.gscConnection.findFirst({
      where: owner,
      orderBy: { updatedAt: 'desc' },
    });
  }

  if (!connection) {
    return {
      error: 'Connect a Google account before selecting a Search Console property.',
    } as const;
  }

  return { connection } as const;
}

async function loadProperties(refreshToken: string) {
  const config = getGscOAuthConfig();
  const accessToken = await refreshGscAccessToken(refreshToken, config);
  return getGscSiteProperties(accessToken);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  if (process.env.CLOUD_MODE) return unauthorized();

  const { auth, error } = await parseRequest(request);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canUpdateWebsite(auth, websiteId))) return unauthorized();

  try {
    const result = await getWebsiteConnection(websiteId);
    if ('error' in result) return badRequest({ message: result.error });

    const properties = await loadProperties(
      decryptGscToken(result.connection.encryptedRefreshToken),
    );
    const mapping = await prisma.client.gscWebsiteProperty.findUnique({
      where: { websiteId },
      select: { connectionId: true, propertyUrl: true },
    });

    return json({
      googleEmail: result.connection.googleEmail,
      properties,
      selectedProperty: mapping?.connectionId === result.connection.id ? mapping.propertyUrl : null,
    });
  } catch (error) {
    return serverError(error);
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  if (process.env.CLOUD_MODE) return unauthorized();

  const { auth, body, error } = await parseRequest(request, searchConsolePropertySelectionSchema);
  if (error) return error();

  const { websiteId } = await params;
  if (!(await canUpdateWebsite(auth, websiteId))) return unauthorized();

  try {
    const result = await getWebsiteConnection(websiteId);
    if ('error' in result) return badRequest({ message: result.error });

    const properties = await loadProperties(
      decryptGscToken(result.connection.encryptedRefreshToken),
    );
    const selected = properties.find(property => property.siteUrl === body.propertyUrl);

    // Only allow a property Google says this exact connected account can access.
    if (!selected) {
      return badRequest({
        message: 'That Search Console property is not accessible to the connected Google account.',
      });
    }

    await prisma.client.gscWebsiteProperty.upsert({
      where: { websiteId },
      create: {
        websiteId,
        connectionId: result.connection.id,
        propertyUrl: selected.siteUrl,
      },
      update: {
        connectionId: result.connection.id,
        propertyUrl: selected.siteUrl,
      },
    });

    return json({ propertyUrl: selected.siteUrl, permissionLevel: selected.permissionLevel });
  } catch (error) {
    return serverError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  if (process.env.CLOUD_MODE) return unauthorized();

  const { auth, error } = await parseRequest(request);
  if (error) return error();

  const { websiteId } = await params;

  if (!(await canUpdateWebsite(auth, websiteId))) return unauthorized();

  try {
    const result = await prisma.client.gscWebsiteProperty.deleteMany({
      where: { websiteId },
    });

    return json({ success: true, removed: result.count > 0 });
  } catch (error) {
    return serverError(error);
  }
}
