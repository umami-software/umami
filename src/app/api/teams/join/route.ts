import { z } from 'zod';
import { ROLES } from '@/lib/constants';
import { getTeamMemberCapacity } from '@/lib/load';
import { parseRequest } from '@/lib/request';
import { badRequest, json, notFound, unauthorized } from '@/lib/response';
import {
  createTeamUser,
  findTeam,
  TeamMemberLimitError,
  TeamMembershipExistsError,
} from '@/queries/prisma';

export async function POST(request: Request) {
  const schema = z.object({
    accessCode: z.string().max(50),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { accessCode } = body;

  const team = await findTeam({
    where: {
      accessCode,
      deletedAt: null,
    },
  });

  if (!team) {
    return notFound({ message: 'Team not found.', code: 'team-not-found' });
  }

  const { limit, full } = await getTeamMemberCapacity(team.id);

  if (full) {
    return unauthorized({ message: 'Team member limit reached.' });
  }

  try {
    const user = await createTeamUser(auth.user.id, team.id, ROLES.teamMember, limit);

    return json(user);
  } catch (e: unknown) {
    if (e instanceof TeamMemberLimitError) {
      return unauthorized({ message: e.message });
    }

    if (e instanceof TeamMembershipExistsError) {
      return badRequest({ message: 'User is already a team member.' });
    }

    throw e;
  }
}
