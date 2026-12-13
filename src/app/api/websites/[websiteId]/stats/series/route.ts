import { getCompareDate } from '@/lib/date';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteStatsSeries } from '@/queries/sql';
import { analyticsQuerySchema } from '../../analytics-schema';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, analyticsQuerySchema);

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSection(auth, websiteId, ['overview', 'compare']))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);
  const series = await getWebsiteStatsSeries(websiteId, filters);

  if (!filters.compare) {
    return json({ series, startDate: filters.startDate, endDate: filters.endDate });
  }

  const { startDate, endDate } = getCompareDate(
    filters.compare,
    filters.startDate,
    filters.endDate,
    undefined,
    filters.timezone,
  );

  const compareSeries = await getWebsiteStatsSeries(websiteId, { ...filters, startDate, endDate });

  return json({
    series,
    startDate: filters.startDate,
    endDate: filters.endDate,
    compare: { series: compareSeries, startDate, endDate },
  });
}
