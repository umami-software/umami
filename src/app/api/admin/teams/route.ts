import { listAdminTeamsQuerySchema } from '@/app/api/teams/request-schema';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { canViewAllTeams } from '@/permissions';
import { getTeams } from '@/queries/prisma/team';

export async function GET(request: Request) {
  const { auth, query, error } = await parseRequest(request, listAdminTeamsQuerySchema);

  if (error) {
    return error();
  }

  if (!(await canViewAllTeams(auth))) {
    return unauthorized();
  }

  const teams = await getTeams(
    {
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
              },
            },
          },
        },
        _count: {
          select: {
            websites: {
              where: { deletedAt: null },
            },
            members: {
              where: {
                user: { deletedAt: null },
              },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    },
    query,
  );

  return json(teams);
}
