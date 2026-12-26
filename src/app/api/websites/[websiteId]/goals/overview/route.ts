import { goalParametersSchema, goalsOverviewQuerySchema } from '@/lib/analytics-schema';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewWebsiteSection } from '@/permissions';
import { getReports } from '@/queries/prisma';
import { type GoalDefinition, getGoalsStats } from '@/queries/sql/goals/getGoal';

/**
 * A page of saved goals, each with its stats for the date range and filters, so the goal list
 * needs one request rather than one per goal. Every goal's stats come from a single query.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const { auth, query, error } = await parseRequest(request, goalsOverviewQuerySchema);
  if (error) return error();
  const { websiteId } = await params;
  if (!(await canViewWebsiteSection(auth, websiteId, 'goals'))) return unauthorized();

  const { page, pageSize, maxResults, search } = query;
  const [result, filters] = await Promise.all([
    getReports(
      { where: { websiteId, type: 'goal', website: { deletedAt: null } } },
      { page, pageSize, maxResults, search },
    ),
    getQueryFilters(query, websiteId),
  ]);

  // A goal whose saved parameters no longer parse is listed without stats.
  const goals = result.data.flatMap(({ id, parameters }) => {
    const parsed = goalParametersSchema.safeParse(parameters);
    return parsed.success ? [{ id, ...parsed.data } as GoalDefinition] : [];
  });
  const stats = await getGoalsStats(
    websiteId,
    goals,
    { startDate: filters.startDate, endDate: filters.endDate },
    filters,
  );

  return json({
    ...result,
    data: result.data.map(goal => ({ ...goal, stats: stats[goal.id] ?? null })),
  });
}
