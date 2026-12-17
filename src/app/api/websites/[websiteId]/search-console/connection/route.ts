import { json, unauthorized, badRequest } from '@/lib/response';
import { parseRequest } from '@/lib/request';
import prisma from '@/lib/prisma';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';

/** Returns the Google account connected to this website's owner, if any. */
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

  const owner = website.teamId ? { teamId: website.teamId } : { userId: website.userId! };
  const connection = await prisma.client.gscConnection.findFirst({
    where: owner,
    orderBy: { updatedAt: 'desc' },
    select: { id: true, googleEmail: true },
  });

  const mapping = connection
    ? await prisma.client.gscWebsiteProperty.findUnique({
        where: { websiteId },
        select: { connectionId: true, propertyUrl: true },
      })
    : null;

  return json({
    connected: !!connection,
    googleEmail: connection?.googleEmail ?? null,
    propertyUrl: mapping?.connectionId === connection?.id ? mapping.propertyUrl : null,
  });
}
