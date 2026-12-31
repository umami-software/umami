import { funnelsOverviewQuerySchema, savedFunnelParametersSchema } from '@/lib/analytics-schema';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getReports } from '@/queries/prisma';
import { type FunnelParameters, getFunnel, getFunnelTimes } from '@/queries/sql/funnels/getFunnel';

/**
 * A page of saved funnels, each with its step stats and step times for the date range and filters,
 * so the funnel list needs one request rather than two per funnel.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, funnelsOverviewQuerySchema);
  if (error) return error();
  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'funnels'))) return unauthorized();

  const { page, pageSize, maxResults, search } = query;
  const [result, filters] = await Promise.all([
    getReports(
      { where: { websiteId, type: 'funnel', website: { deletedAt: null } } },
      { page, pageSize, maxResults, search },
    ),
    getQueryFilters(query, websiteId),
  ]);

  // A funnel whose saved parameters no longer parse is listed without stats.
  const data = await Promise.all(
    result.data.map(async funnel => {
      const parsed = savedFunnelParametersSchema.safeParse(funnel.parameters);

      if (!parsed.success) {
        return { ...funnel, stats: null, times: null };
      }

      const parameters = { ...parsed.data, ...filters } as FunnelParameters;
      const [stats, times] = await Promise.all([
        getFunnel(websiteId, parameters, filters),
        getFunnelTimes(websiteId, parameters, filters),
      ]);

      return { ...funnel, stats, times };
    }),
  );

  return json({ ...result, data });
}
