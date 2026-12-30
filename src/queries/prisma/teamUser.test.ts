import { beforeEach, expect, test, vi } from 'vitest';
import { Prisma } from '@/generated/prisma/client';
import prisma from '@/lib/prisma';
import { createTeamUser, TeamMembershipExistsError } from './teamUser';

vi.mock('@/lib/crypto', () => ({
  uuid: vi.fn(() => 'generated-team-user-id'),
}));

vi.mock('@/lib/prisma', () => ({
  default: {
    transaction: vi.fn(),
  },
}));

const transactionMock = vi.mocked(prisma.transaction);

beforeEach(() => {
  transactionMock.mockReset();
});

test('createTeamUser runs inside a Serializable transaction and creates membership', async () => {
  const created = {
    id: 'generated-team-user-id',
    userId: 'user-1',
    teamId: 'team-1',
    role: 'team-member',
  };
  const findFirstMock = vi.fn().mockResolvedValue(null);
  const createMock = vi.fn().mockResolvedValue(created);

  transactionMock.mockImplementation(async (callback: any) =>
    callback({
      teamUser: {
        findFirst: findFirstMock,
        create: createMock,
      },
    }),
  );

  const result = await createTeamUser('user-1', 'team-1', 'team-member');

  expect(result).toEqual(created);
  expect(transactionMock).toHaveBeenCalledTimes(1);
  expect(transactionMock).toHaveBeenCalledWith(expect.any(Function), {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });
  expect(findFirstMock).toHaveBeenCalledWith({
    where: {
      teamId: 'team-1',
      userId: 'user-1',
      team: { deletedAt: null },
    },
  });
  expect(createMock).toHaveBeenCalledWith({
    data: {
      id: 'generated-team-user-id',
      userId: 'user-1',
      teamId: 'team-1',
      role: 'team-member',
    },
  });
});

test('createTeamUser throws TeamMembershipExistsError when membership exists inside transaction', async () => {
  const findFirstMock = vi.fn().mockResolvedValue({ id: 'existing-id' });
  const createMock = vi.fn();

  transactionMock.mockImplementation(async (callback: any) =>
    callback({
      teamUser: {
        findFirst: findFirstMock,
        create: createMock,
      },
    }),
  );

  await expect(createTeamUser('user-1', 'team-1', 'team-member')).rejects.toThrow(
    TeamMembershipExistsError,
  );
  expect(createMock).not.toHaveBeenCalled();
  expect(transactionMock).toHaveBeenCalledTimes(1);
});

test('createTeamUser retries on P2034 serialization conflict and succeeds', async () => {
  const created = {
    id: 'generated-team-user-id',
    userId: 'user-1',
    teamId: 'team-1',
    role: 'team-member',
  };
  const p2034Error = Object.assign(new Error('Transaction failed due to write conflict'), {
    code: 'P2034',
  });
  const findFirstMock = vi.fn().mockResolvedValue(null);
  const createMock = vi.fn().mockResolvedValue(created);

  transactionMock
    .mockRejectedValueOnce(p2034Error)
    .mockRejectedValueOnce(p2034Error)
    .mockImplementationOnce(async (callback: any) =>
      callback({
        teamUser: {
          findFirst: findFirstMock,
          create: createMock,
        },
      }),
    );

  const result = await createTeamUser('user-1', 'team-1', 'team-member');

  expect(result).toEqual(created);
  expect(transactionMock).toHaveBeenCalledTimes(3);
  expect(createMock).toHaveBeenCalledTimes(1);
});

const conflicts = [
  Object.assign(new Error('Transaction failed due to write conflict'), { code: 'P2034' }),
  new Error('TransactionWriteConflict', {
    cause: { kind: 'TransactionWriteConflict', originalCode: '40001' },
  }),
];

test.each(conflicts)('createTeamUser detects a member after retrying %s', async conflict => {
  const findFirstMock = vi.fn().mockResolvedValue({ id: 'existing-id' });
  const createMock = vi.fn();

  transactionMock.mockRejectedValueOnce(conflict).mockImplementationOnce(async (callback: any) =>
    callback({
      teamUser: {
        findFirst: findFirstMock,
        create: createMock,
      },
    }),
  );

  await expect(createTeamUser('user-1', 'team-1', 'team-member')).rejects.toThrow(
    TeamMembershipExistsError,
  );
  expect(transactionMock).toHaveBeenCalledTimes(2);
  expect(createMock).not.toHaveBeenCalled();
});

test.each(conflicts)('createTeamUser rethrows %s after exhausting retries', async conflict => {
  transactionMock.mockRejectedValue(conflict);

  await expect(createTeamUser('user-1', 'team-1', 'team-member')).rejects.toBe(conflict);
  expect(transactionMock).toHaveBeenCalledTimes(3);
});

test.each([
  Object.assign(new Error('Database connection failed'), { code: 'P1001' }),
  new Error('ConnectionClosed', { cause: { kind: 'ConnectionClosed' } }),
])('createTeamUser does not retry %s', async dbError => {
  transactionMock.mockRejectedValue(dbError);

  await expect(createTeamUser('user-1', 'team-1', 'team-member')).rejects.toBe(dbError);
  expect(transactionMock).toHaveBeenCalledTimes(1);
});
