import type { Session, Website } from '@/generated/prisma/client';
import redis from '@/lib/redis';
import { getCloudWebsiteLimit } from '@/lib/subscription';
import {
  getTeamUserCount,
  getTeamWebsiteCount,
  getWebsite,
  getWebsiteCount,
} from '@/queries/prisma';
import { getWebsiteSession } from '@/queries/sql';

export async function fetchWebsite(websiteId: string): Promise<Website> {
  let website = null;

  if (redis.enabled) {
    website = await redis.client.fetch(`website:${websiteId}`, () => getWebsite(websiteId), 86400);
  } else {
    website = await getWebsite(websiteId);
  }

  if (!website || website.deletedAt) {
    return null;
  }

  return website;
}

export async function fetchSession(websiteId: string, sessionId: string): Promise<Session> {
  let session = null;

  if (redis.enabled) {
    session = await redis.client.fetch(
      `session:${sessionId}`,
      () => getWebsiteSession(websiteId, sessionId),
      86400,
    );
  } else {
    session = await getWebsiteSession(websiteId, sessionId);
  }

  if (!session) {
    return null;
  }

  return session;
}

export async function fetchAccount(userId: string) {
  const account = await redis.client.get(`account:${userId}`);

  return account;
}

export async function fetchTeam(teamId: string) {
  const team = await redis.client.get(`team:${teamId}`);

  return team;
}

export type BillingScope = {
  accountId?: string | null;
  teamId?: string | null;
};

export async function getEntityBillingScope({
  userId,
  teamId,
}: Pick<Website, 'userId' | 'teamId'>): Promise<BillingScope> {
  if (!teamId) {
    return { accountId: userId };
  }

  if (!process.env.CLOUD_MODE || !redis.enabled) {
    return { teamId };
  }

  const team = await fetchTeam(teamId);

  return { accountId: team?.teamOwnerId, teamId };
}

export const getWebsiteBillingScope = getEntityBillingScope;

export async function getTeamBillingScope(teamId: string): Promise<BillingScope> {
  if (!process.env.CLOUD_MODE || !redis.enabled) {
    return { teamId };
  }

  const team = await fetchTeam(teamId);

  return { accountId: team?.teamOwnerId, teamId };
}

export async function getBillingAccess(scope: BillingScope, userId?: string | null) {
  if (!process.env.CLOUD_MODE || !redis.enabled) {
    return { isPastDue: false, isOwner: false };
  }

  const billingStatus = scope.accountId
    ? (await fetchAccount(scope.accountId))?.billingStatus
    : null;

  return {
    isPastDue: billingStatus === 'past_due',
    isOwner: !!userId && userId === scope.accountId,
  };
}

export async function addTeamBillingStatus<T extends { id: string }>(teams: T[]) {
  if (!process.env.CLOUD_MODE || !redis.enabled) {
    return teams;
  }

  return Promise.all(
    teams.map(async team => {
      const cachedTeam = await fetchTeam(team.id);
      const account = cachedTeam?.teamOwnerId ? await fetchAccount(cachedTeam.teamOwnerId) : null;

      return {
        ...team,
        billingStatus: account?.billingStatus ?? null,
      };
    }),
  );
}

// Each team and each personal account is counted separately against its own limit.
export async function isWebsiteLimitReached(userId: string, teamId?: string | null) {
  if (!process.env.CLOUD_MODE) {
    return false;
  }

  const account = teamId ? await fetchTeam(teamId) : await fetchAccount(userId);
  const websiteLimit = getCloudWebsiteLimit(account);

  if (websiteLimit === null) {
    return false;
  }

  const count = teamId ? await getTeamWebsiteCount(teamId) : await getWebsiteCount(userId);

  return count >= websiteLimit;
}

export async function getTeamMemberCapacity(teamId: string) {
  // 0 means unlimited. Cache keys written before teamMemberLimit existed don't limit members.
  const limit: number = process.env.CLOUD_MODE
    ? ((await fetchTeam(teamId))?.teamMemberLimit ?? 0)
    : 0;

  return { limit, full: !!limit && (await getTeamUserCount(teamId)) >= limit };
}

export async function getCollectionBlockReason(accountId?: string | null) {
  if (!process.env.CLOUD_MODE || !redis.enabled || !accountId) {
    return null;
  }

  return redis.client.get(`user:block:${accountId}`);
}

export async function isCollectionBlocked(accountId?: string | null) {
  return !!(await getCollectionBlockReason(accountId));
}

export async function isWebsiteCollectionBlocked(website: Website) {
  if (!process.env.CLOUD_MODE || !redis.enabled) {
    return false;
  }

  const accountId = website.teamId
    ? (await fetchTeam(website.teamId))?.teamOwnerId
    : website.userId;

  return isCollectionBlocked(accountId);
}
