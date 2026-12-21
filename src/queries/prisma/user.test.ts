import { beforeEach, describe, expect, test, vi } from 'vitest';
import { deleteUser, getUserByUsername } from './user';

const {
  findUniqueMock,
  websiteFindManyMock,
  teamFindManyMock,
  linkFindManyMock,
  pixelFindManyMock,
  boardFindManyMock,
  gscConnectionDeleteManyMock,
  gscWebsitePropertyDeleteManyMock,
  gscOAuthStateDeleteManyMock,
  transactionMock,
} = vi.hoisted(() => ({
  findUniqueMock: vi.fn(),
  websiteFindManyMock: vi.fn(),
  teamFindManyMock: vi.fn(),
  linkFindManyMock: vi.fn(),
  pixelFindManyMock: vi.fn(),
  boardFindManyMock: vi.fn(),
  gscConnectionDeleteManyMock: vi.fn(),
  gscWebsitePropertyDeleteManyMock: vi.fn(),
  gscOAuthStateDeleteManyMock: vi.fn(),
  transactionMock: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      user: {
        findUnique: findUniqueMock,
        update: vi.fn(),
        delete: vi.fn(),
      },
      website: {
        findMany: websiteFindManyMock,
        updateMany: vi.fn(),
        deleteMany: vi.fn(),
      },
      team: {
        findMany: teamFindManyMock,
        deleteMany: vi.fn(),
      },
      link: {
        findMany: linkFindManyMock,
        deleteMany: vi.fn(),
        updateMany: vi.fn(),
      },
      pixel: {
        findMany: pixelFindManyMock,
        deleteMany: vi.fn(),
        updateMany: vi.fn(),
      },
      board: {
        findMany: boardFindManyMock,
        deleteMany: vi.fn(),
      },
      teamUser: {
        deleteMany: vi.fn(),
      },
      gscConnection: {
        deleteMany: gscConnectionDeleteManyMock,
      },
      gscWebsiteProperty: {
        deleteMany: gscWebsitePropertyDeleteManyMock,
      },
      gscOAuthState: {
        deleteMany: gscOAuthStateDeleteManyMock,
      },
      eventData: { deleteMany: vi.fn() },
      sessionData: { deleteMany: vi.fn() },
      websiteEvent: { deleteMany: vi.fn() },
      session: { deleteMany: vi.fn() },
      report: { deleteMany: vi.fn() },
      share: { deleteMany: vi.fn() },
    },
    transaction: transactionMock,
  },
}));

vi.mock('@/lib/redis', () => ({
  default: { enabled: false },
}));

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
  beforeEach(() => {
    vi.clearAllMocks();

    websiteFindManyMock.mockResolvedValue([]);
    teamFindManyMock.mockResolvedValue([{ id: 'team-1' }, { id: 'team-2' }]);
    linkFindManyMock.mockResolvedValue([]);
    pixelFindManyMock.mockResolvedValue([]);
    boardFindManyMock.mockResolvedValue([]);
    gscConnectionDeleteManyMock.mockResolvedValue({ count: 3 });
    gscWebsitePropertyDeleteManyMock.mockResolvedValue({ count: 1 });
    gscOAuthStateDeleteManyMock.mockResolvedValue({ count: 1 });
    transactionMock.mockResolvedValue([]);
    delete process.env.CLOUD_MODE;
  });

  test('deletes GSC data owned by the user and their teams', async () => {
    websiteFindManyMock
      .mockResolvedValueOnce([{ id: 'website-1' }])
      .mockResolvedValueOnce([{ id: 'team-website-1' }]);

    await deleteUser('user-1');

    expect(gscWebsitePropertyDeleteManyMock).toHaveBeenCalledWith({
      where: {
        websiteId: { in: ['website-1', 'team-website-1'] },
      },
    });

    expect(gscOAuthStateDeleteManyMock).toHaveBeenCalledWith({
      where: {
        OR: [
          { userId: 'user-1' },
          { websiteId: { in: ['website-1', 'team-website-1'] } },
        ],
      },
    });

    expect(gscConnectionDeleteManyMock).toHaveBeenCalledWith({
      where: {
        OR: [
          { userId: 'user-1' },
          { teamId: { in: ['team-1', 'team-2'] } },
        ],
      },
    });
  });

  test('cleans up GSC mappings and OAuth states while preserving connections in Cloud Mode', async () => {
    process.env.CLOUD_MODE = '1';
    websiteFindManyMock.mockResolvedValue([{ id: 'website-1' }]);

    await deleteUser('user-1');

    expect(gscWebsitePropertyDeleteManyMock).toHaveBeenCalledWith({
      where: { websiteId: { in: ['website-1'] } },
    });

    expect(gscOAuthStateDeleteManyMock).toHaveBeenCalledWith({
      where: {
        OR: [{ userId: 'user-1' }, { websiteId: { in: ['website-1'] } }],
      },
    });

    expect(gscConnectionDeleteManyMock).not.toHaveBeenCalled();
  });
});
