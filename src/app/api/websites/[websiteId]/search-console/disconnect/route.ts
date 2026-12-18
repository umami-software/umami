import prisma from '@/lib/prisma';
import { parseRequest } from '@/lib/request';
import { json, serverError, unauthorized } from '@/lib/response';
import { canUpdateWebsite } from '@/permissions';
import { getWebsite } from '@/queries/prisma';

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
    const website = await getWebsite(websiteId);

    if (!website || (!website.userId && !website.teamId)) {
      return unauthorized();
    }

    const owner = website.teamId
      ? { teamId: website.teamId }
      : website.userId
        ? { userId: website.userId }
        : null;

    if (!owner) return unauthorized();

    // Match the connection-selection behavior used by the properties endpoint.
    const connection = await prisma.client.gscConnection.findFirst({
      where: owner,
      orderBy: { updatedAt: 'desc' },
    });

    if (!connection) {
      return json({ success: true, disconnected: false });
    }

    // Remove all website mappings belonging to this shared connection,
    // then remove the encrypted credentials in one transaction.
    await prisma.client.$transaction([
      prisma.client.gscWebsiteProperty.deleteMany({
        where: { connectionId: connection.id },
      }),
      prisma.client.gscConnection.delete({
        where: { id: connection.id },
      }),
    ]);

    return json({ success: true, disconnected: true });
  } catch (error) {
    return serverError(error);
  }
}
