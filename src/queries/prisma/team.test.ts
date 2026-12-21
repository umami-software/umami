import { beforeEach, describe, expect, test, vi } from 'vitest';
import { deleteTeam, getUserTeams } from './team';

const {
  pagedQueryMock,
  transactionMock,
  websiteFindManyMock,
  linkFindManyMock,
  pixelFindManyMock,
  boardFindManyMock,
  gscConnectionDeleteManyMock,
  deleteWebsiteMock,
} = vi.hoisted(() => ({
  pagedQueryMock: vi.fn(),
  transactionMock: vi.fn(),
  websiteFindManyMock: vi.fn(),
  linkFindManyMock: vi.fn(),
  pixelFindManyMock: vi.fn(),
  boardFindManyMock: vi.fn(),
  gscConnectionDeleteManyMock: vi.fn(),
  deleteWebsiteMock: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    client: {
      website: { findMany: websiteFindManyMock },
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
      share: { deleteMany: vi.fn() },
      teamUser: { deleteMany: vi.fn() },
      gscConnection: {
        deleteMany: gscConnectionDeleteManyMock,
      },
      team: {
        delete: vi.fn(),
        update: vi.fn(),
      },
    },
    getSearchParameters: () => ({}),
    pagedQuery: pagedQueryMock,
    transaction: transactionMock,
  },
}));

vi.mock('@/lib/redis', () => ({ default: { enabled: false } }));
vi.mock('./website', () => ({
  deleteWebsite: deleteWebsiteMock,
}));

const team = (id: string, role: string) => ({
  id,
  name: id,
  accessCode: `code-${id}`,
  members: [
    { userId: 'user-1', role },
    { userId: 'someone-else', role: 'team-owner' },
  ],
});

// The access code lets anyone join a team as a full member. A view-only member who reads it
// could leave and rejoin with more access, so only roles that can edit the team receive it.
test('getUserTeams only returns the access code to team owners and managers', async () => {
  pagedQueryMock.mockResolvedValue({
    data: [
      team('owned', 'team-owner'),
      team('managed', 'team-manager'),
      team('member', 'team-member'),
      team('viewer', 'team-view-only'),
    ],
    count: 4,
  });

  const { data } = await getUserTeams('user-1');
  const codes = Object.fromEntries(data.map((t: any) => [t.id, t.accessCode]));

  expect(codes).toEqual({
    owned: 'code-owned',
    managed: 'code-managed',
    member: undefined,
    viewer: undefined,
  });
  expect(data.find((t: any) => t.id === 'viewer')).not.toHaveProperty('accessCode');
});

describe('deleteTeam', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    websiteFindManyMock.mockResolvedValue([]);
    linkFindManyMock.mockResolvedValue([]);
    pixelFindManyMock.mockResolvedValue([]);
    boardFindManyMock.mockResolvedValue([]);
    gscConnectionDeleteManyMock.mockResolvedValue({ count: 1 });
    transactionMock.mockResolvedValue([]);
    delete process.env.CLOUD_MODE;
  });

  test('deletes active team websites before deleting the team', async () => {
    websiteFindManyMock.mockResolvedValue([
      { id: 'website-1' },
      { id: 'website-2' },
    ]);

    await deleteTeam('team-1');

    expect(deleteWebsiteMock).toHaveBeenCalledTimes(2);
    expect(deleteWebsiteMock).toHaveBeenNthCalledWith(1, 'website-1');
    expect(deleteWebsiteMock).toHaveBeenNthCalledWith(2, 'website-2');
  });

  test('deletes GSC connections owned by the team', async () => {
    await deleteTeam('team-1');

    expect(gscConnectionDeleteManyMock).toHaveBeenCalledWith({
      where: { teamId: 'team-1' },
    });
  });

  test('preserves GSC connections in Cloud Mode', async () => {
    process.env.CLOUD_MODE = '1';

    await deleteTeam('team-1');

    expect(gscConnectionDeleteManyMock).not.toHaveBeenCalled();
  });
});
