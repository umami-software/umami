import { listTeamsQuerySchema } from '@/app/api/teams/request-schema';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { getUserTeams } from '@/queries/prisma';

export async function GET(request: Request, { params }: { params: Promise<{ userId: string }> }) {
  const { auth, query, error } = await parseRequest(request, listTeamsQuerySchema);

  if (error) {
    return error();
  }

  const { userId } = await params;

  if (auth.user.id !== userId && !auth.user.isAdmin) {
    return unauthorized();
  }

  const teams = await getUserTeams(userId, query);

  return json(teams);
}
