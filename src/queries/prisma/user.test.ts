import { beforeEach, describe, expect, test, vi } from 'vitest';
import { deleteUser, getUserByUsername } from './user';

const { clientMock, findUniqueMock, findWebsitesMock, findTeamsMock, transactionMock } = vi.hoisted(
  () => ({
    clientMock: {} as Record<string, any>,
    findUniqueMock: vi.fn(),
    findWebsitesMock: vi.fn(),
    findTeamsMock: vi.fn(),
    transactionMock: vi.fn(),
  }),
);

vi.mock('@/lib/prisma', () => {
  // Writes return a description of themselves, so a test can read what the transaction receives.
  const model = (name: string) => ({
    findMany: async () => [],
    deleteMany: (args: any) => ({ name: `${name}.deleteMany`, ...args }),
    update: (args: any) => ({ name: `${name}.update`, ...args }),
    updateMany: (args: any) => ({ name: `${name}.updateMany`, ...args }),
    delete: (args: any) => ({ name: `${name}.delete`, ...args }),
  });

  return {
    default: {
      client: Object.assign(clientMock, {
        user: { ...model('user'), findUnique: findUniqueMock },
        website: { ...model('website'), findMany: findWebsitesMock },
        team: { ...model('team'), findMany: findTeamsMock },
        ...Object.fromEntries(
          [
            'board',
            'eventData',
            'link',
            'pixel',
            'report',
            'session',
            'sessionData',
            'share',
            'teamUser',
            'userConfig',
            'websiteEvent',
          ].map(name => [name, model(name)]),
        ),
      }),
      transaction: transactionMock,
    },
  };
});

vi.mock('@/lib/redis', () => ({ default: { enabled: false } }));

describe('getUserByUsername', () => {
  beforeEach(() => {
    findUniqueMock.mockReset();
    findUniqueMock.mockResolvedValue(null);
  });

  test('normalizes usernames to lowercase before lookup', async () => {
    await getUserByUsername('KaKi87', { includePassword: true });

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: {
        username: 'kaki87',
        deletedAt: null,
      },
      select: {
        id: true,
        username: true,
        password: true,
        role: true,
        createdAt: true,
        twoFactorRequired: true,
      },
    });
  });

  test('can include deleted users while still lowercasing the username', async () => {
    await getUserByUsername('KaKi87', { showDeleted: true });

    expect(findUniqueMock).toHaveBeenCalledWith({
      where: {
        username: 'kaki87',
      },
      select: {
        id: true,
        username: true,
        password: false,
        role: true,
        createdAt: true,
        twoFactorRequired: true,
      },
    });
  });
});

describe('deleteUser', () => {
  const teamWebsite = (id: string, teamId: string, ownerId?: string) => ({
    id,
    userId: null,
    teamId,
    team: { members: ownerId ? [{ userId: ownerId }] : [] },
  });

  // Deletes "leaver", who made reports on the given websites, and returns the report writes.
  async function getReportWrites(reportWebsites: object[], ownedTeams: object[] = []) {
    findWebsitesMock.mockImplementation(async ({ where }) =>
      where.reports ? reportWebsites : [{ id: 'own-website' }],
    );
    findTeamsMock.mockResolvedValue(ownedTeams);
    transactionMock.mockReset();
    transactionMock.mockResolvedValue([]);

    await deleteUser('leaver');

    return transactionMock.mock.calls[0][0].filter(({ name }) => name.startsWith('report.'));
  }

  const deleteRemaining = {
    name: 'report.deleteMany',
    where: { OR: [{ websiteId: { in: ['own-website'] } }, { userId: 'leaver' }] },
  };

  test('hands reports on a team website to the team owner before deleting the rest', async () => {
    expect(await getReportWrites([teamWebsite('team-website', 'team', 'team-owner')])).toEqual([
      {
        name: 'report.updateMany',
        data: { userId: 'team-owner' },
        where: { userId: 'leaver', websiteId: 'team-website' },
      },
      deleteRemaining,
    ]);
  });

  test("hands reports on another user's website to that user", async () => {
    const website = { id: 'other-website', userId: 'other-user', teamId: null, team: null };

    expect(await getReportWrites([website])).toEqual([
      {
        name: 'report.updateMany',
        data: { userId: 'other-user' },
        where: { userId: 'leaver', websiteId: 'other-website' },
      },
      deleteRemaining,
    ]);
  });

  test('deletes reports when the team goes with the user or has no owner', async () => {
    const websites = [
      teamWebsite('owned-team-website', 'owned-team', 'leaver'),
      teamWebsite('ownerless-website', 'ownerless-team'),
    ];

    expect(await getReportWrites(websites, [{ id: 'owned-team' }])).toEqual([deleteRemaining]);
  });

  // Cloud keeps the website row, so a share left behind would still point at a real website.
  test.each(['', '1'])(
    'deletes the shares of the websites, with CLOUD_MODE "%s"',
    async cloudMode => {
      vi.stubEnv('CLOUD_MODE', cloudMode);

      try {
        await getReportWrites([]);
      } finally {
        vi.unstubAllEnvs();
      }

      expect(transactionMock.mock.calls[0][0]).toContainEqual({
        name: 'share.deleteMany',
        where: { entityId: { in: ['own-website'] } },
      });
    },
  );

  test('finds a report that a lagging replica does not show yet', async () => {
    const saved = [teamWebsite('team-website', 'team', 'team-owner')];
    clientMock.$primary = () => ({ website: { findMany: async () => saved } });

    try {
      expect(await getReportWrites([])).toEqual([
        {
          name: 'report.updateMany',
          data: { userId: 'team-owner' },
          where: { userId: 'leaver', websiteId: 'team-website' },
        },
        deleteRemaining,
      ]);
    } finally {
      delete clientMock.$primary;
    }
  });
});
