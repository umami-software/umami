import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import redis from '@/lib/redis';
import { parseRequest } from '@/lib/request';
import { canTransferWebsiteToTeam, canTransferWebsiteToUser } from '@/permissions';
import { getTeamWebsiteCount, getWebsiteCount, transferWebsite } from '@/queries/prisma';
import { POST } from './route';

vi.mock('@/lib/redis', () => ({
  default: { enabled: true, client: { get: vi.fn() } },
}));

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canTransferWebsiteToTeam: vi.fn(),
  canTransferWebsiteToUser: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  getTeamWebsiteCount: vi.fn(),
  getWebsiteCount: vi.fn(),
  transferWebsite: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getWebsiteSession: vi.fn(),
}));

const pro = { hasSubscription: true, isPro: true, websiteLimit: 20 };

async function transfer(body: { userId?: string; teamId?: string }, isAdmin = false) {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: { id: 'user-1', isAdmin } },
    body,
    error: undefined,
  } as any);

  return POST(new Request('http://localhost', { method: 'POST' }), {
    params: Promise.resolve({ websiteId: 'website-1' }),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('CLOUD_MODE', '1');
  vi.mocked(canTransferWebsiteToTeam).mockResolvedValue(true);
  vi.mocked(canTransferWebsiteToUser).mockResolvedValue(true);
  vi.mocked(transferWebsite).mockResolvedValue({ id: 'website-1' } as any);
  vi.mocked(redis.client.get).mockResolvedValue(pro);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

// Otherwise the paid limit could be bypassed by creating websites in a team and moving them.
test('rejects a transfer into an account or team that is at its website limit', async () => {
  vi.mocked(getWebsiteCount).mockResolvedValue(20);
  vi.mocked(getTeamWebsiteCount).mockResolvedValue(20);

  expect((await transfer({ userId: 'user-1' })).status).toBe(401);
  expect((await transfer({ teamId: 'team-1' })).status).toBe(401);
  expect(transferWebsite).not.toHaveBeenCalled();
});

test('only counts websites in the destination', async () => {
  vi.mocked(getWebsiteCount).mockResolvedValue(20);
  vi.mocked(getTeamWebsiteCount).mockResolvedValue(19);

  expect((await transfer({ teamId: 'team-1' })).status).toBe(200);
});

test('website packs make room for more transfers', async () => {
  vi.mocked(redis.client.get).mockImplementation(async key =>
    key === 'account:user-1' ? { ...pro, websiteLimit: 40 } : pro,
  );
  vi.mocked(getWebsiteCount).mockResolvedValue(20);

  expect((await transfer({ userId: 'user-1' })).status).toBe(200);
});

test('does not limit admins or self-hosted transfers', async () => {
  vi.mocked(getWebsiteCount).mockResolvedValue(100);

  expect((await transfer({ userId: 'user-2' }, true)).status).toBe(200);

  vi.stubEnv('CLOUD_MODE', '');

  expect((await transfer({ userId: 'user-1' })).status).toBe(200);
});
