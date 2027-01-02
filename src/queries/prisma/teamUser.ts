import { Prisma, type TeamUser } from '@/generated/prisma/client';
import { uuid } from '@/lib/crypto';
import prisma from '@/lib/prisma';
import type { PageResult, QueryFilters } from '@/lib/types';

import TeamUserFindManyArgs = Prisma.TeamUserFindManyArgs;

const MAX_RETRIES = 3;

export class TeamMemberLimitError extends Error {
  constructor() {
    super('Team member limit reached.');
    this.name = 'TeamMemberLimitError';
  }
}

export class TeamMembershipExistsError extends Error {
  constructor(message = 'User is already a team member.') {
    super(message);
    this.name = 'TeamMembershipExistsError';
  }
}

export type TeamUserListItem = TeamUser & {
  user?: {
    id: string;
    username: string;
  };
};

export async function findTeamUser(criteria: Prisma.TeamUserFindUniqueArgs) {
  return prisma.client.teamUser.findUnique(criteria);
}

export async function getTeamUser(teamId: string, userId: string) {
  return prisma.client.teamUser.findFirst({
    where: {
      teamId,
      userId,
      team: { deletedAt: null },
    },
  });
}

export async function getTeamUsers(
  criteria: TeamUserFindManyArgs,
  filters?: QueryFilters,
): Promise<PageResult<TeamUserListItem[]>> {
  const { search } = filters;

  const where: Prisma.TeamUserWhereInput = {
    ...criteria.where,
    ...prisma.getSearchParameters(search, [{ user: { username: 'contains' } }]),
  };

  return prisma.pagedQuery(
    'teamUser',
    {
      ...criteria,
      where,
    },
    filters,
  );
}

export async function getTeamUserCount(teamId: string, tx?: Prisma.TransactionClient) {
  return (tx ?? prisma.client).teamUser.count({
    where: {
      teamId,
      user: {
        deletedAt: null,
      },
    },
  });
}

export async function createTeamUser(
  userId: string,
  teamId: string,
  role: string,
  memberLimit = 0,
): Promise<TeamUser> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      return await prisma.transaction(
        async (tx: Prisma.TransactionClient): Promise<TeamUser> => {
          // Read the whole team's count on every serializable attempt, including retries.
          if (memberLimit && (await getTeamUserCount(teamId, tx)) >= memberLimit) {
            throw new TeamMemberLimitError();
          }

          const existing = await tx.teamUser.findFirst({
            where: {
              teamId,
              userId,
              team: { deletedAt: null },
            },
          });

          if (existing) {
            throw new TeamMembershipExistsError();
          }

          return tx.teamUser.create({
            data: {
              id: uuid(),
              userId,
              teamId,
              role,
            },
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error: unknown) {
      // A conflict at commit can reach us directly from the PostgreSQL adapter.
      const err = error as { code?: string; cause?: { kind?: string } };
      if (
        attempt < MAX_RETRIES &&
        (err?.code === 'P2034' || err?.cause?.kind === 'TransactionWriteConflict')
      ) {
        continue;
      }

      throw error;
    }
  }
}

export async function updateTeamUser(teamUserId: string, data: Prisma.TeamUserUpdateInput) {
  return prisma.client.teamUser.update({
    where: {
      id: teamUserId,
    },
    data,
  });
}

export async function deleteTeamUser(teamId: string, userId: string) {
  return prisma.client.teamUser.deleteMany({
    where: {
      teamId,
      userId,
    },
  });
}
