import { isRelationalOnly } from '@/lib/db';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, ok, unauthorized } from '@/lib/response';
import {
  filterParams,
  pagingParams,
  replayParams,
  searchParams,
  withDateRange,
} from '@/lib/schema';
import { canDeleteWebsite, canViewAuthenticatedWebsite } from '@/permissions';
import { deleteReplaysByWebsite } from '@/queries/prisma';
import { getReplayDistinctIds, getSessionReplays } from '@/queries/sql';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withDateRange({
    ...filterParams,
    ...replayParams,
    ...pagingParams,
    ...searchParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewAuthenticatedWebsite(auth, websiteId))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);

  const data = await getSessionReplays(websiteId, filters);
  const distinctIds = await getReplayDistinctIds(
    websiteId,
    data.data.map(({ id }) => id),
  );

  return json({
    ...data,
    data: data.data.map(row => ({ ...row, distinctIds: distinctIds[row.id] })),
  });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, error } = await parseRequest(request);

  if (error) {
    return error();
  }

  if (!isRelationalOnly()) {
    return badRequest({ message: 'Replay deletion is only available with relational storage.' });
  }

  const { websiteId } = await params;

  if (!(await canDeleteWebsite(auth, websiteId))) {
    return unauthorized();
  }

  await deleteReplaysByWebsite(websiteId);

  return ok();
}
