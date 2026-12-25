import { z } from 'zod';
import { uuid } from '@/lib/crypto';
import { isEntityIdInUse } from '@/lib/entity';
import { fetchAccount, fetchTeam } from '@/lib/load';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, forbidden, json, serverError, unauthorized } from '@/lib/response';
import { pagingParams, searchParams, sortingParams } from '@/lib/schema';
import { canCreateCloudLinks } from '@/lib/subscription';
import { isValidLinkUrl } from '@/lib/url';
import { canCreateTeamWebsite, canCreateWebsite } from '@/permissions';
import { createLink, getUserLinks } from '@/queries/prisma';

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

  const links = await getUserLinks(auth.user.id, filters);

  return json(links);
}

export async function POST(request: Request) {
  const schema = z.object({
    name: z.string().max(100),
    // Same rule as the link form; a relative url makes the /q redirect fail.
    url: z
      .string()
      .trim()
      .max(500)
      .refine(url => isValidLinkUrl(url, !!process.env.CLOUD_MODE), { message: 'Invalid URL.' }),
    slug: z.string().min(8).max(100),
    teamId: z.string().nullable().optional(),
    id: z.uuid().nullable().optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { id, name, url, slug, teamId } = body;

  const canCreate = teamId
    ? await canCreateTeamWebsite(auth, teamId)
    : await canCreateWebsite(auth);

  if (!canCreate) {
    return unauthorized();
  }

  // Only creating needs a paid plan; existing links keep redirecting and stay editable. Checked
  // after access, so a caller outside a team cannot learn the team's plan.
  if (process.env.CLOUD_MODE) {
    const account = teamId ? await fetchTeam(teamId) : await fetchAccount(auth.user.id);

    if (!canCreateCloudLinks(account)) {
      return forbidden({ message: 'Pro subscription required.' });
    }
  }

  // Ids share one namespace with every entity and user; see isEntityIdInUse.
  if (id && (await isEntityIdInUse(id))) {
    return badRequest({ message: 'ID already in use.' });
  }

  const data: any = {
    id: id ?? uuid(),
    name,
    url,
    slug,
    teamId,
  };

  if (!teamId) {
    data.userId = auth.user.id;
  }

  try {
    const result = await createLink(data);

    return json(result);
  } catch (e: any) {
    if (e.message.toLowerCase().includes('unique constraint') && e.message.includes('slug')) {
      return badRequest({ code: 'duplicate-slug', message: 'That slug is already taken.' });
    }

    return serverError(e);
  }
}
