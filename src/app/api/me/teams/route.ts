import { listTeamsQuerySchema } from '@/app/api/teams/request-schema';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json } from '@/lib/response';
import { getUserTeams } from '@/queries/prisma';

export async function GET(request: Request) {
  const { auth, query, error } = await parseRequest(request, listTeamsQuerySchema);

  if (error) {
    return error();
  }

  const filters = await getQueryFilters(query);

  const teams = await getUserTeams(auth.user.id, filters);

  return json(teams);
}
