import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import redis from '@/lib/redis';
import { parseRequest } from '@/lib/request';
import { createTeamUser, findTeam, getTeamUserCount } from '@/queries/prisma';
import { POST } from './route';

vi.mock('@/lib/redis', () => ({
  default: { enabled: true, client: { get: vi.fn() } },
}));

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  createTeamUser: vi.fn(),
  findTeam: vi.fn(),
  getTeamUserCount: vi.fn(),
  TeamMembershipExistsError: class extends Error {},
}));

vi.mock('@/queries/sql', () => ({
  getWebsiteSession: vi.fn(),
}));

async function join(teamMemberLimit: number | undefined, members: number) {
  vi.mocked(redis.client.get).mockResolvedValue({ hasSubscription: true, teamMemberLimit });
  vi.mocked(getTeamUserCount).mockResolvedValue(members);

  return (await POST(new Request('http://localhost', { method: 'POST' }))).status;
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CLOUD_MODE', '1');
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: { accessCode: 'team_code' },
    error: undefined,
  } as any);
  vi.mocked(findTeam).mockResolvedValue({ id: 'team-1' } as any);
  vi.mocked(createTeamUser).mockResolvedValue({ id: 'team-user-1' } as any);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Otherwise the paid limit could be bypassed by sharing the team's access code.
test('rejects new members once the team is at its limit', async () => {
  expect(await join(10, 10)).toBe(401);
  expect(createTeamUser).not.toHaveBeenCalled();
  expect(await join(10, 9)).toBe(200);
  expect(await join(20, 10)).toBe(200);
});

test('does not limit Business teams, older cache keys or self-hosted teams', async () => {
  expect(await join(0, 100)).toBe(200);
  expect(await join(undefined, 100)).toBe(200);

  vi.stubEnv('CLOUD_MODE', '');

  expect(await join(10, 100)).toBe(200);
});
