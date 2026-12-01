import { beforeEach, describe, expect, test, vi } from 'vitest';
import { getBillingAccess, getTeamBillingScope } from '@/lib/load';
import { getTeamUser } from '@/queries/prisma';
import {
  canCreateTeam,
  canCreateTeamWebsite,
  canDeleteTeam,
  canDeleteTeamUser,
  canEnforceTwoFactorAuthForTeam,
  canUpdateTeam,
  canViewAllTeams,
  canViewTeam,
  canViewTeamSubscription,
} from './team';

vi.mock('@/queries/prisma', () => ({
  getTeamUser: vi.fn(),
}));

vi.mock('@/lib/load', () => ({
  getBillingAccess: vi.fn(),
  getTeamBillingScope: vi.fn(),
}));

vi.mock('@/lib/auth', async () => {
  const { ROLE_PERMISSIONS } = await import('@/lib/constants');

  return {
    hasPermission: (role: string, permission: string | string[]) =>
      (Array.isArray(permission) ? permission : [permission]).some(p =>
        ROLE_PERMISSIONS[role]?.includes(p),
      ),
  };
});

const adminUser = { id: 'admin-1', username: 'admin', role: 'admin', isAdmin: true };
const normalUser = { id: 'user-1', username: 'user', role: 'user', isAdmin: false };
const viewOnlyUser = { id: 'user-2', username: 'viewer', role: 'view-only', isAdmin: false };

beforeEach(() => {
  vi.mocked(getTeamUser).mockReset();
  vi.mocked(getBillingAccess).mockResolvedValue({ isPastDue: false, isOwner: false });
  vi.mocked(getTeamBillingScope).mockResolvedValue({ accountId: 'owner-1', teamId: 'team-1' });
});

describe('canViewTeam', () => {
  test('denies when there is no user', async () => {
    await expect(canViewTeam({}, 'team-1')).resolves.toBe(false);
  });

  test('allows admins without a membership lookup', async () => {
    await expect(canViewTeam({ user: adminUser }, 'team-1')).resolves.toBe(true);
    expect(getTeamUser).not.toHaveBeenCalled();
  });

  test('allows a team member when the team is current', async () => {
    const membership = { role: 'team-member' };
    vi.mocked(getTeamUser).mockResolvedValue(membership as any);
    await expect(canViewTeam({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });

  test('denies a non-member', async () => {
    vi.mocked(getTeamUser).mockResolvedValue(null as any);
    await expect(canViewTeam({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  test('denies team members while the team is past due', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);
    vi.mocked(getBillingAccess).mockResolvedValue({ isPastDue: true, isOwner: false });

    await expect(canViewTeam({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  test('allows the subscription lookup for a past-due team', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);

    await expect(canViewTeamSubscription({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });
});

describe('canCreateTeam', () => {
  test('denies when there is no user', async () => {
    await expect(canCreateTeam({})).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canCreateTeam({ user: adminUser })).resolves.toBe(true);
  });

  test('allows a user role', async () => {
    await expect(canCreateTeam({ user: normalUser })).resolves.toBe(true);
  });

  test('denies a view-only role', async () => {
    await expect(canCreateTeam({ user: viewOnlyUser })).resolves.toBe(false);
  });
});

describe('canUpdateTeam', () => {
  test('denies when there is no user', async () => {
    await expect(canUpdateTeam({}, 'team-1')).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canUpdateTeam({ user: adminUser }, 'team-1')).resolves.toBe(true);
  });

  test('allows a team owner', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-owner' } as any);
    await expect(canUpdateTeam({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });

  test('allows a team manager', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-manager' } as any);
    await expect(canUpdateTeam({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });

  test('denies a team member (lacks team:update)', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);
    await expect(canUpdateTeam({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  test('denies a non-member', async () => {
    vi.mocked(getTeamUser).mockResolvedValue(null as any);
    await expect(canUpdateTeam({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  // Admins downgrade users to view-only to remove write access, so a team role must not
  // let them change the team name, access code or members.
  test('denies a globally view-only team owner', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-owner' } as any);
    await expect(canUpdateTeam({ user: viewOnlyUser }, 'team-1')).resolves.toBe(false);
  });
});

describe('canDeleteTeam', () => {
  test('denies when there is no user', async () => {
    await expect(canDeleteTeam({}, 'team-1')).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canDeleteTeam({ user: adminUser }, 'team-1')).resolves.toBe(true);
  });

  test('allows a team owner', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-owner' } as any);
    await expect(canDeleteTeam({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });

  test('denies a team manager (lacks team:delete)', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-manager' } as any);
    await expect(canDeleteTeam({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  test('denies a globally view-only team owner', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-owner' } as any);
    await expect(canDeleteTeam({ user: viewOnlyUser }, 'team-1')).resolves.toBe(false);
  });
});

describe('canDeleteTeamUser', () => {
  test('denies when there is no user', async () => {
    await expect(canDeleteTeamUser({}, 'team-1', 'remove-1')).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canDeleteTeamUser({ user: adminUser }, 'team-1', 'remove-1')).resolves.toBe(true);
  });

  test('allows a user to remove themselves', async () => {
    await expect(canDeleteTeamUser({ user: normalUser }, 'team-1', 'user-1')).resolves.toBe(true);
    expect(getTeamUser).not.toHaveBeenCalled();
  });

  test('allows a team manager to remove another user', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-manager' } as any);
    await expect(canDeleteTeamUser({ user: normalUser }, 'team-1', 'other-user')).resolves.toBe(
      true,
    );
  });

  test('denies a team member removing another user', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);
    await expect(canDeleteTeamUser({ user: normalUser }, 'team-1', 'other-user')).resolves.toBe(
      false,
    );
  });

  test('denies a globally view-only team manager removing another user', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-manager' } as any);
    await expect(canDeleteTeamUser({ user: viewOnlyUser }, 'team-1', 'other-user')).resolves.toBe(
      false,
    );
  });

  // Leaving a team only reduces access, so view-only users can still do it.
  test('allows a globally view-only user to remove themselves', async () => {
    await expect(canDeleteTeamUser({ user: viewOnlyUser }, 'team-1', 'user-2')).resolves.toBe(true);
  });
});

describe('canCreateTeamWebsite', () => {
  test('denies when there is no user', async () => {
    await expect(canCreateTeamWebsite({}, 'team-1')).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canCreateTeamWebsite({ user: adminUser }, 'team-1')).resolves.toBe(true);
  });

  test('allows a team member with website:create', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);
    await expect(canCreateTeamWebsite({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });

  test('denies a team-view-only member', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-view-only' } as any);
    await expect(canCreateTeamWebsite({ user: normalUser }, 'team-1')).resolves.toBe(false);
  });

  // Global view-only users must not create anything, even in a team they own.
  test('denies a globally view-only user who owns the team', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-owner' } as any);
    await expect(canCreateTeamWebsite({ user: viewOnlyUser }, 'team-1')).resolves.toBe(false);
  });

  // Team resources are billed to the team, so a past-due personal account must not block them.
  test('allows a member whose personal account is past due when the team is current', async () => {
    vi.mocked(getTeamUser).mockResolvedValue({ role: 'team-member' } as any);
    vi.mocked(getBillingAccess).mockImplementation(async scope => ({
      isPastDue: scope.accountId === normalUser.id,
      isOwner: false,
    }));

    await expect(canCreateTeamWebsite({ user: normalUser }, 'team-1')).resolves.toBe(true);
  });
});

describe('canViewAllTeams', () => {
  test('allows admins', async () => {
    await expect(canViewAllTeams({ user: adminUser })).resolves.toBe(true);
  });

  test('denies non-admins', async () => {
    await expect(canViewAllTeams({ user: normalUser })).resolves.toBe(false);
  });

  test('denies when there is no user', async () => {
    await expect(canViewAllTeams({})).resolves.toBe(false);
  });
});

describe('canEnforceTwoFactorAuthForTeam', () => {
  test('denies when there is no user', async () => {
    await expect(canEnforceTwoFactorAuthForTeam({}, 'team-1')).resolves.toBe(false);
  });

  test('allows admins', async () => {
    await expect(canEnforceTwoFactorAuthForTeam({ user: adminUser }, 'team-1')).resolves.toBe(true);
  });

  test('denies non-admins', async () => {
    await expect(canEnforceTwoFactorAuthForTeam({ user: normalUser }, 'team-1')).resolves.toBe(
      false,
    );
  });
});
