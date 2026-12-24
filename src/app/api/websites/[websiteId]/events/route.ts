import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { filterParams, pagingParams, searchParams, withDateRange } from '@/lib/schema';
import { canViewWebsiteSectionRows } from '@/permissions';
import { getWebsiteEvents } from '@/queries/sql';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withDateRange({
    ...filterParams,
    ...pagingParams,
    ...searchParams,
  });

  const { auth, query, error } = await parseRequest(request, schema, {
    keepParams: ['eventType'],
  });

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSectionRows(auth, websiteId, 'events'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId, auth);

  const data = await getWebsiteEvents(websiteId, filters);

  return json(data);
}
