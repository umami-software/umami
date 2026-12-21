import { isGscConnectionOwnedByWebsite } from '@/lib/google-search-console/connection-owner';
import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';

/** Returns the mapped Google account, or the latest owner connection when unmapped. */
export async function GET(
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

  // Connection details are account information, so only website managers can view them.
  if (!(await canUpdateWebsite(auth, websiteId))) {
    return unauthorized();
  }

  const website = await getWebsite(websiteId);

  if (!website || (!website.userId && !website.teamId)) {
    return badRequest({ message: 'Website not found or has no owner.' });
  }

  const owner = website.teamId
    ? { teamId: website.teamId, userId: null }
    : website.userId
      ? { userId: website.userId, teamId: null }
      : null;

  if (!owner) {
    return badRequest({ message: 'Website not found or has no owner.' });
  }

  const mapping = await prisma.client.gscWebsiteProperty.findUnique({
    where: { websiteId },
    select: { connectionId: true, propertyUrl: true },
  });

  const mappedConnection = mapping
    ? await prisma.client.gscConnection.findUnique({
      where: { id: mapping.connectionId },
      select: { id: true, googleEmail: true, userId: true, teamId: true },
    })
    : null;

  let connection =
    mappedConnection && isGscConnectionOwnedByWebsite(mappedConnection, website)
      ? mappedConnection
      : null;

  if (!connection) {
    connection = await prisma.client.gscConnection.findFirst({
      where: owner,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, googleEmail: true, userId: true, teamId: true },
    });
  }

  return json({
    connected: !!connection,
    googleEmail: connection?.googleEmail ?? null,
    propertyUrl:
      mapping && connection && mapping.connectionId === connection.id ? mapping.propertyUrl : null,
  });
}
