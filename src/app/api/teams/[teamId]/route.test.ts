import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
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
  vi.stubEnv('basePath', '/analytics');
  vi.clearAllMocks();
  vi.mocked(parseRequest).mockResolvedValue({ auth: { user: { id: 'user-1' } } } as any);
  vi.mocked(getTeam).mockResolvedValue({ id: 'team-1', name: 'Team', accessCode: 'secret' } as any);
});

afterEach(() => {
  vi.unstubAllEnvs();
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

test('POST saves a normalized public URL with the existing team settings', async () => {
  const response = await updateAsMember({
    name: 'Team',
    accessCode: 'team-code',
    publicUrl: ' https://track.example.com/analytics/// ',
  });

  expect(response.status).toBe(200);
  expect(canUpdateTeam).toHaveBeenCalledWith({ user: { id: 'user-1' } }, 'team-1');
  expect(updateTeam).toHaveBeenCalledWith('team-1', {
    name: 'Team',
    accessCode: 'team-code',
    publicUrl: 'https://track.example.com/analytics',
  });
});

test.each([null, '', '   '])('POST clears the public URL when given %s', async publicUrl => {
  const response = await updateAsMember({ publicUrl });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', { publicUrl: null });
});

test('POST does not change omitted URL settings', async () => {
  const response = await updateAsMember({ name: 'Renamed' });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', { name: 'Renamed' });
});

test.each([
  'https://track.example.com',
  'https://track.example.com/other',
  'https://track.example.com/analytics/nested',
  'https://track.example.com/Analytics',
])('POST rejects a public URL that does not match the instance base path: %s', async publicUrl => {
  const response = await updateAsMember({ publicUrl });

  expect(response.status).toBe(400);
  expect(updateTeam).not.toHaveBeenCalled();
});

test('POST accepts a root public URL when the instance has no base path', async () => {
  vi.stubEnv('basePath', '');

  const response = await updateAsMember({ publicUrl: ' https://track.example.com/// ' });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', { publicUrl: 'https://track.example.com' });
});

test('POST rejects a nested public URL when the instance has no base path', async () => {
  vi.stubEnv('basePath', '');

  const response = await updateAsMember({ publicUrl: 'https://track.example.com/analytics' });

  expect(response.status).toBe(400);
  expect(updateTeam).not.toHaveBeenCalled();
});

test.each([
  'javascript:alert(1)',
  'https://username:secret@track.example.com/analytics',
  'https://track.example.com/analytics?key=secret',
  'https://track.example.com/analytics#fragment',
  `https://track.example.com/${'p'.repeat(500)}`,
  123,
])('POST rejects an invalid public URL: %s', async publicUrl => {
  const response = await updateAsMember({ publicUrl });
  const result = await response.json();

  expect(response.status).toBe(400);
  expect(result.error.code).toBe('bad-request');
  expect(result.error.properties.publicUrl.errors.length).toBeGreaterThan(0);
  expect(updateTeam).not.toHaveBeenCalled();
});

test('POST denies public URL changes to members without team update permission', async () => {
  const response = await updateAsMember(
    { publicUrl: 'https://track.example.com/analytics' },
    false,
  );

  expect(response.status).toBe(401);
  expect((await response.json()).error.message).toBe('You must be the owner/manager of this team.');
  expect(updateTeam).not.toHaveBeenCalled();
});

test('POST saves separate tracking bases alongside the general public URL', async () => {
  const response = await updateAsMember({
    name: 'Team',
    publicUrl: 'https://analytics.example.com/analytics',
    linksUrl: ' https://example.com/q/// ',
    pixelsUrl: ' https://pixel.example.com/p/// ',
  });

  expect(response.status).toBe(200);
  expect(updateTeam).toHaveBeenCalledWith('team-1', {
    name: 'Team',
    publicUrl: 'https://analytics.example.com/analytics',
    linksUrl: 'https://example.com/q',
    pixelsUrl: 'https://pixel.example.com/p',
  });
});

describe.each(['linksUrl', 'pixelsUrl'] as const)('%s', field => {
  test.each([null, '', '   '])('POST clears the override when given %s', async value => {
    const response = await updateAsMember({ [field]: value });

    expect(response.status).toBe(200);
    expect(updateTeam).toHaveBeenCalledWith('team-1', { [field]: null });
  });

  test.each([
    'https://example.com',
    'https://example.com/custom/tracking',
    'https://example.com/encoded%20path',
    'http://localhost:3000/events',
  ])('POST accepts a full base independently of the instance base path: %s', async value => {
    const response = await updateAsMember({ [field]: value });

    expect(response.status).toBe(200);
    expect(updateTeam).toHaveBeenCalledWith('team-1', { [field]: value });
  });

  test('POST accepts a base at the database length limit', async () => {
    const value = `https://example.com/${'a'.repeat(480)}`;
    expect(value).toHaveLength(500);

    const response = await updateAsMember({ [field]: value });

    expect(response.status).toBe(200);
    expect(updateTeam).toHaveBeenCalledWith('team-1', { [field]: value });
  });

  test.each([
    'javascript:alert(1)',
    '//example.com/q',
    'https://username:secret@example.com/q',
    'https://example.com/q?source=campaign',
    'https://example.com/q#fragment',
    'https://example.com/a path',
    'https://example.com/a\\path',
    'https://example.com/a\npath',
    'https://example.com/a\tpath',
    `https://example.com/${'a'.repeat(481)}`,
    123,
  ])('POST rejects an invalid complete base: %s', async value => {
    const response = await updateAsMember({ [field]: value });
    const result = await response.json();

    expect(response.status).toBe(400);
    expect(result.error.code).toBe('bad-request');
    expect(result.error.properties[field].errors.length).toBeGreaterThan(0);
    expect(updateTeam).not.toHaveBeenCalled();
  });

  test('POST requires existing team update permission', async () => {
    const response = await updateAsMember({ [field]: 'https://example.com/q' }, false);

    expect(response.status).toBe(401);
    expect(updateTeam).not.toHaveBeenCalled();
  });
});

test('GET exposes the URL settings to members without exposing the team access code', async () => {
  vi.mocked(canUpdateTeam).mockResolvedValue(false);
  vi.mocked(getTeam).mockResolvedValue({
    id: 'team-1',
    name: 'Team',
    accessCode: 'secret',
    publicUrl: 'https://track.example.com/analytics',
    linksUrl: 'https://example.com/q',
    pixelsUrl: 'https://pixel.example.com/p',
  } as any);

  expect(await getAsMember()).toEqual({
    id: 'team-1',
    name: 'Team',
    publicUrl: 'https://track.example.com/analytics',
    linksUrl: 'https://example.com/q',
    pixelsUrl: 'https://pixel.example.com/p',
  });
});
