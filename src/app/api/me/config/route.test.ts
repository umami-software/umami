import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  getUserConfigs: vi.fn(),
  saveUserConfigs: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({
  checkAuth: vi.fn().mockResolvedValue({ user: { id: 'user-1' } }),
}));

vi.mock('@/queries/prisma/userConfig', () => ({
  getUserConfigs: mocks.getUserConfigs,
  saveUserConfigs: mocks.saveUserConfigs,
}));

vi.mock('@/queries/prisma', () => ({ getWebsiteSegment: vi.fn() }));

vi.mock('@/lib/load', () => ({ fetchAccount: vi.fn(), fetchWebsite: vi.fn() }));

vi.mock('@/lib/request', async importOriginal => {
  const actual = await importOriginal<typeof import('@/lib/request')>();

  return { ...actual, parseRequest: vi.fn(actual.parseRequest) };
});

const parseRequestMock = vi.mocked(parseRequest);

function post(body: unknown) {
  return POST(
    new Request('http://localhost/api/me/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(() => {
  mocks.getUserConfigs.mockReset();
  mocks.saveUserConfigs.mockReset();
  mocks.getUserConfigs.mockResolvedValue({ locale: 'fr-FR' });
});

test('GET returns the current user settings', async () => {
  const response = await GET(new Request('http://localhost/api/me/config'));

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ locale: 'fr-FR' });
  expect(mocks.getUserConfigs).toHaveBeenCalledWith('user-1');
});

test('GET returns the auth error when unauthenticated', async () => {
  parseRequestMock.mockResolvedValueOnce({
    auth: null,
    error: () => new Response(null, { status: 401 }),
  });

  const response = await GET(new Request('http://localhost/api/me/config'));

  expect(response.status).toBe(401);
  expect(mocks.getUserConfigs).not.toHaveBeenCalled();
});

test('POST saves settings, including removals, and returns all settings', async () => {
  const response = await post({
    locale: 'fr-FR',
    dashboard: { websiteOrder: ['a', 'b'] },
    'base-color': 'zinc',
    'accent-color': 'pink',
    theme: null,
  });

  expect(response.status).toBe(200);
  expect(mocks.saveUserConfigs).toHaveBeenCalledWith('user-1', {
    locale: 'fr-FR',
    dashboard: { websiteOrder: ['a', 'b'] },
    'base-color': 'zinc',
    'accent-color': 'pink',
    theme: null,
  });
  await expect(response.json()).resolves.toEqual({ locale: 'fr-FR' });
});

test('POST rejects unknown settings', async () => {
  const response = await post({ unknown: 'value' });

  expect(response.status).toBe(400);
  expect(mocks.saveUserConfigs).not.toHaveBeenCalled();
});

test('POST rejects an empty update', async () => {
  const response = await post({});

  expect(response.status).toBe(400);
  expect(mocks.saveUserConfigs).not.toHaveBeenCalled();
});

test('POST rejects oversized settings', async () => {
  const response = await post({ dashboard: { websiteOrder: ['x'.repeat(70 * 1024)] } });

  expect(response.status).toBe(400);
  expect(mocks.saveUserConfigs).not.toHaveBeenCalled();
});
