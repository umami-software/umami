import { z } from 'zod';
import { isWebsiteLimitReached } from '@/lib/load';
import { parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { canTransferWebsiteToTeam, canTransferWebsiteToUser } from '@/permissions';
import { transferWebsite } from '@/queries/prisma';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = z.object({
    userId: z.uuid().optional(),
    teamId: z.uuid().optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;
  const { userId, teamId } = body;

  if (userId) {
    if (!(await canTransferWebsiteToUser(auth, websiteId, userId))) {
      return unauthorized();
    }

    if (!auth.user.isAdmin && (await isWebsiteLimitReached(userId))) {
      return unauthorized({ message: 'Website limit reached.' });
    }

    const website = await transferWebsite(websiteId, {
      userId,
      teamId: null,
    });

    return json(website);
  } else if (teamId) {
    if (!(await canTransferWebsiteToTeam(auth, websiteId, teamId))) {
      return unauthorized();
    }

    if (!auth.user.isAdmin && (await isWebsiteLimitReached(auth.user.id, teamId))) {
      return unauthorized({ message: 'Website limit reached.' });
    }

    const website = await transferWebsite(websiteId, {
      userId: null,
      teamId,
    });

    return json(website);
  }

  return badRequest();
}
