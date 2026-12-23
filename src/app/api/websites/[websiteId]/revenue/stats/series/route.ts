import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import type { RevenuParameters } from '@/queries/sql/revenue/getRevenueChart';
import { getRevenueStatsSeries } from '@/queries/sql/revenue/getRevenueStatsSeries';
import { revenueQuerySchema } from '../../../analytics-schema';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, revenueQuerySchema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSection(auth, websiteId, 'revenue'))) {
    return unauthorized();
  }

  const { currency, startAt, endAt, startDate, endDate } = query;
  const filters = await getQueryFilters(
    startAt != null && endAt != null
      ? query
      : { ...query, startAt: startDate?.getTime(), endAt: endDate?.getTime() },
    websiteId,
  );
  const parameters = { ...filters, currency } as RevenuParameters;

  return json({ series: await getRevenueStatsSeries(websiteId, parameters, filters) });
}
