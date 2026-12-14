import { beforeEach, expect, test, vi } from 'vitest';
import { isRelationalOnly } from '@/lib/db';
import { parseRequest } from '@/lib/request';
import { canDeleteWebsite } from '@/permissions';
import { deleteReplaysByWebsite } from '@/queries/prisma';
import { DELETE } from './route';

vi.mock('@/lib/db', () => ({
  isRelationalOnly: vi.fn(),
}));

vi.mock('@/lib/request', () => ({
  getQueryFilters: vi.fn(),
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canDeleteWebsite: vi.fn(),
  canViewAuthenticatedWebsite: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  deleteReplaysByWebsite: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getReplayDistinctIds: vi.fn(),
  getSessionReplays: vi.fn(),
}));

const isRelationalOnlyMock = vi.mocked(isRelationalOnly);
const parseRequestMock = vi.mocked(parseRequest);
const canDeleteWebsiteMock = vi.mocked(canDeleteWebsite);
const deleteReplaysByWebsiteMock = vi.mocked(deleteReplaysByWebsite);

const url = 'http://localhost/api/websites/website-1/replays';
const context = { params: Promise.resolve({ websiteId: 'website-1' }) };

beforeEach(() => {
  isRelationalOnlyMock.mockReset();
  parseRequestMock.mockReset();
  canDeleteWebsiteMock.mockReset();
  deleteReplaysByWebsiteMock.mockReset();
});

test('DELETE rejects replay deletion for non-relational storage', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(false);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(400);
  expect(canDeleteWebsiteMock).not.toHaveBeenCalled();
  expect(deleteReplaysByWebsiteMock).not.toHaveBeenCalled();
});

test('DELETE returns unauthorized when the user cannot delete the website', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);
  canDeleteWebsiteMock.mockResolvedValue(false);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(401);
  expect(deleteReplaysByWebsiteMock).not.toHaveBeenCalled();
});

test('DELETE removes all replays for the website', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);
  canDeleteWebsiteMock.mockResolvedValue(true);
  deleteReplaysByWebsiteMock.mockResolvedValue(12);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ ok: true });
  expect(deleteReplaysByWebsiteMock).toHaveBeenCalledWith('website-1');
});
