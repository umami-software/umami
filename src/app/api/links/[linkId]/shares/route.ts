import { z } from 'zod';
import { ENTITY_TYPE } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import { getRandomChars } from '@/lib/generate';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { anyObjectParam, filterParams, pagingParams } from '@/lib/schema';
import { canUpdateLink, canViewLink } from '@/permissions';
import { createShare, getSharesByEntityId } from '@/queries/prisma';

export async function GET(request: Request, { params }: { params: Promise<{ linkId: string }> }) {
  const schema = z.object({
    ...filterParams,
    ...pagingParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { linkId } = await params;
  const { page, pageSize, search } = query;

  // Listing returns every share slug, so it requires a signed-in user's own access.
  // A share token for this link does not grant it.
  if (!(await canViewLink({ user: auth.user }, linkId))) {
    return unauthorized();
  }

  const data = await getSharesByEntityId(linkId, {
    page,
    pageSize,
    search,
  });

  return json(data);
}

export async function POST(request: Request, { params }: { params: Promise<{ linkId: string }> }) {
  const schema = z.object({
    name: z.string().max(200),
    parameters: anyObjectParam.optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { linkId } = await params;
  const { name, parameters } = body;
  const shareParameters = parameters ?? {};

  if (!(await canUpdateLink(auth, linkId))) {
    return unauthorized();
  }

  const share = await createShare({
    id: uuid(),
    entityId: linkId,
    shareType: ENTITY_TYPE.link,
    name,
    slug: getRandomChars(16),
    parameters: shareParameters,
  });

  return json(share);
}
