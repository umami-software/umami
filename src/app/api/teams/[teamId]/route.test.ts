import { beforeEach, expect, test, vi } from 'vitest';
import { z } from 'zod';
import { parseRequest } from '@/lib/request';
import { badRequest } from '@/lib/response';
import { canUpdateTeam } from '@/permissions';
import { getTeam, updateTeam } from '@/queries/prisma';
import { GET, POST } from './route';

vi.mock('@/lib/request', () => ({ parseRequest: vi.fn() }));
vi.mock('@/permissions', () => ({
  canDeleteTeam: vi.fn(),
  canUpdateTeam: vi.fn(),
  canViewTeam: vi.fn().mockResolvedValue(true),
}));
vi.mock('@/queries/prisma', () => ({
  deleteTeam: vi.fn(),
  getTeam: vi.fn(),
  updateTeam: vi.fn(),
}));

const getAsMember = () =>
  GET(new Request('http://localhost/api/teams/team-1'), {
    params: Promise.resolve({ teamId: 'team-1' }),
  }).then(r => r.json());

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(parseRequest).mockResolvedValue({ auth: { user: { id: 'user-1' } } } as any);
  vi.mocked(getTeam).mockResolvedValue({ id: 'team-1', name: 'Team', accessCode: 'secret' } as any);
});

// The access code lets anyone join as a full member, so a view-only member reading it could
// leave and rejoin with write access to every team website.
test('members who cannot edit the team do not receive the access code', async () => {
  vi.mocked(canUpdateTeam).mockResolvedValue(false);

  const team = await getAsMember();

  expect(team).toEqual({ id: 'team-1', name: 'Team' });
});

test('owners and managers still receive the access code for the team settings form', async () => {
  vi.mocked(canUpdateTeam).mockResolvedValue(true);

  const team = await getAsMember();

  expect(team.accessCode).toBe('secret');
});

const updateAsMember = (body: Record<string, unknown>, allowed = true) => {
  vi.mocked(canUpdateTeam).mockResolvedValue(allowed);
  vi.mocked(parseRequest).mockImplementation(async (request, schema: z.ZodType) => {
    const result = schema.safeParse(await request.json());

    return result.success
      ? { auth: { user: { id: 'user-1' } }, body: result.data }
      : { error: () => badRequest(z.treeifyError(result.error)) };
  });
  vi.mocked(updateTeam).mockResolvedValue({ id: 'team-1', ...body } as any);

  return POST(
    new Request('http://localhost/api/teams/team-1', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ teamId: 'team-1' }) },
  );
};

test('POST saves a normalized pixel URL with the existing team settings', async () => {
  const response = await updateAsMember({
    name: 'Team',
    accessCode: 'team-code',
    pixelsUrl: ' https://pixel.example.com/analytics/p/// ',
  });

  expect(response.status).toBe(200);
  expect(canUpdateTeam).toHaveBeenCalledWith({ user: { id: 'user-1' } }, 'team-1');
  expect(updateTeam).toHaveBeenCalledWith('team-1', {
    name: 'Team',
    accessCode: 'team-code',
    pixelsUrl: 'https://pixel.example.com/analytics/p',
  });
});

test.each([null, '', '   '])('POST clears the pixel URL when given %s', async pixelsUrl => {
  const response = await updateAsMember({ pixelsUrl });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', { pixelsUrl: null });
});

test('POST does not change the pixel URL when it is omitted', async () => {
  const response = await updateAsMember({ name: 'Renamed' });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', { name: 'Renamed' });
});

test.each([
  'javascript:alert(1)',
  'https://username:secret@pixel.example.com/p',
  'https://pixel.example.com/p?key=secret',
  'https://pixel.example.com/p#fragment',
  `https://pixel.example.com/${'p'.repeat(500)}`,
  123,
])('POST rejects an invalid pixel URL: %s', async pixelsUrl => {
  const response = await updateAsMember({ pixelsUrl });
  const result = await response.json();

  expect(response.status).toBe(400);
  expect(result.error.code).toBe('bad-request');
  expect(result.error.properties.pixelsUrl.errors.length).toBeGreaterThan(0);
  expect(updateTeam).not.toHaveBeenCalled();
});

test('POST denies pixel URL changes to members without team update permission', async () => {
  const response = await updateAsMember({ pixelsUrl: 'https://pixel.example.com/p' }, false);

  expect(response.status).toBe(401);
  expect((await response.json()).error.message).toBe('You must be the owner/manager of this team.');
  expect(updateTeam).not.toHaveBeenCalled();
});

test('GET exposes the pixel URL to members without exposing the team access code', async () => {
  vi.mocked(canUpdateTeam).mockResolvedValue(false);
  vi.mocked(getTeam).mockResolvedValue({
    id: 'team-1',
    name: 'Team',
    accessCode: 'secret',
    pixelsUrl: 'https://pixel.example.com/p',
  } as any);

  expect(await getAsMember()).toEqual({
    id: 'team-1',
    name: 'Team',
    pixelsUrl: 'https://pixel.example.com/p',
  });
});
