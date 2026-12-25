import { z } from 'zod';
import { uuid } from '@/lib/crypto';
import { isEntityIdInUse } from '@/lib/entity';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, serverError, unauthorized } from '@/lib/response';
import { pagingParams, searchParams, sortingParams } from '@/lib/schema';
import { canCreateTeamWebsite, canCreateWebsite } from '@/permissions';
import { createPixel, getUserPixels } from '@/queries/prisma';

export async function GET(request: Request) {
  const schema = z.object({
    ...pagingParams,
    ...searchParams,
    ...sortingParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const filters = await getQueryFilters(query);

  const links = await getUserPixels(auth.user.id, filters);

  return json(links);
}

export async function POST(request: Request) {
  const schema = z.object({
    name: z.string().max(100),
    slug: z.string().min(8).max(100),
    teamId: z.string().nullable().optional(),
    id: z.uuid().nullable().optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { id, name, slug, teamId } = body;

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
    name,
    slug,
    teamId,
  };

  if (!teamId) {
    data.userId = auth.user.id;
  }

  try {
    const result = await createPixel(data);

    return json(result);
  } catch (e: any) {
    if (e.message.toLowerCase().includes('unique constraint') && e.message.includes('slug')) {
      return badRequest({ code: 'duplicate-slug', message: 'That slug is already taken.' });
    }

    return serverError(e);
  }
}
