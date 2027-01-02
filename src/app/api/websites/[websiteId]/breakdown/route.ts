import { breakdownQuerySchema } from '@/lib/analytics-schema';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { type BreakdownParameters, getBreakdown } from '@/queries/sql/breakdown/getBreakdown';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, breakdownQuerySchema);
  if (error) return error();
  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'breakdown'))) return unauthorized();
  // distinctId values identify individual visitors, so they are only available
  // to shares that expose the Sessions section.
  if (
    query.fields?.includes('distinctId') &&
    !(await canViewWebsiteSection(auth, websiteId, 'sessions'))
  ) {
    return unauthorized();
  }
  const filters = await getQueryFilters(query, websiteId, auth);
  const parameters = { ...query, ...filters } as BreakdownParameters;
  return json(await getBreakdown(websiteId, parameters, filters));
}
