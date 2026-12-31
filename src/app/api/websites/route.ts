import { ENTITY_TYPE } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import { isEntityIdInUse } from '@/lib/entity';
import { isWebsiteLimitReached } from '@/lib/load';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { DEFAULT_SHARE_SECTIONS } from '@/lib/share-sections';
import { canCreateTeamWebsite, canCreateWebsite } from '@/permissions';
import { createShare, createWebsite } from '@/queries/prisma';
import { getAllUserWebsitesIncludingTeamAccess, getUserWebsites } from '@/queries/prisma/website';
import { createWebsiteRequestSchema, listWebsitesQuerySchema } from './request-schema';

export async function GET(request: Request) {
  const { auth, query, error } = await parseRequest(request, listWebsitesQuerySchema);

  if (error) {
    return error();
  }

  const userId = auth.user.id;

  const filters = await getQueryFilters(query);

  if (query.includeTeams) {
    return json(await getAllUserWebsitesIncludingTeamAccess(userId, filters));
  }

  return json(await getUserWebsites(userId, filters));
}

export async function POST(request: Request) {
  const { auth, body, error } = await parseRequest(request, createWebsiteRequestSchema);

  if (error) {
    return error();
  }

  const { id, name, domain, shareId, teamId } = body;

  if (await isWebsiteLimitReached(auth.user.id, teamId)) {
    return unauthorized({ message: 'Website limit reached.' });
  }

  const canCreate = teamId
    ? await canCreateTeamWebsite(auth, teamId)
    : await canCreateWebsite(auth);

  if (!canCreate) {
    return unauthorized();
  }

  // Ids share one namespace with every entity and user; see isEntityIdInUse.
  if (id && (await isEntityIdInUse(id))) {
    return badRequest({ message: 'ID already in use.' });
  }

  const data: any = {
    id: id ?? uuid(),
    createdBy: auth.user.id,
    name,
    domain,
    teamId,
  };

  if (!teamId) {
    data.userId = auth.user.id;
  }

  const website = await createWebsite(data);

  const share = shareId
    ? await createShare({
        id: uuid(),
        entityId: website.id,
        shareType: ENTITY_TYPE.website,
        name: website.name,
        slug: shareId,
        parameters: DEFAULT_SHARE_SECTIONS,
      })
    : null;

  return json({
    ...website,
    shareId: share?.slug ?? null,
  });
}
