import { beforeEach, expect, test, vi } from 'vitest';
import { isRelationalOnly } from '@/lib/db';
import { parseRequest } from '@/lib/request';
import { canDeleteWebsite } from '@/permissions';
import { deleteReplay } from '@/queries/prisma';
import { DELETE } from './route';

vi.mock('@/lib/db', () => ({
  isRelationalOnly: vi.fn(),
}));

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canDeleteWebsite: vi.fn(),
  canViewAuthenticatedWebsite: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  deleteReplay: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getReplayChunks: vi.fn(),
}));

const isRelationalOnlyMock = vi.mocked(isRelationalOnly);
const parseRequestMock = vi.mocked(parseRequest);
const canDeleteWebsiteMock = vi.mocked(canDeleteWebsite);
const deleteReplayMock = vi.mocked(deleteReplay);

const replayId = '6e9c9bde-586e-5966-a607-ff14007e4a8c';
const url = `http://localhost/api/websites/website-1/replays/${replayId}`;
const context = { params: Promise.resolve({ websiteId: 'website-1', replayId }) };

beforeEach(() => {
  isRelationalOnlyMock.mockReset();
  parseRequestMock.mockReset();
  canDeleteWebsiteMock.mockReset();
  deleteReplayMock.mockReset();
});

test('DELETE rejects replay deletion for non-relational storage', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(false);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(400);
  await expect(response.json()).resolves.toMatchObject({
    error: { code: 'bad-request' },
  });
  expect(canDeleteWebsiteMock).not.toHaveBeenCalled();
  expect(deleteReplayMock).not.toHaveBeenCalled();
});

test('DELETE rejects an invalid replay id', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), {
    params: Promise.resolve({ websiteId: 'website-1', replayId: 'not-a-uuid' }),
  });

  expect(response.status).toBe(400);
  expect(canDeleteWebsiteMock).not.toHaveBeenCalled();
  expect(deleteReplayMock).not.toHaveBeenCalled();
});

test('DELETE returns unauthorized when the user cannot delete the website', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);
  canDeleteWebsiteMock.mockResolvedValue(false);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(401);
  expect(deleteReplayMock).not.toHaveBeenCalled();
});

test('DELETE returns not found when the replay does not exist', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);
  canDeleteWebsiteMock.mockResolvedValue(true);
  deleteReplayMock.mockResolvedValue(0);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(404);
  await expect(response.json()).resolves.toMatchObject({
    error: { code: 'not-found', status: 404 },
  });
});

test('DELETE removes the replay when the request is valid', async () => {
  parseRequestMock.mockResolvedValue({ auth: {}, error: undefined } as any);
  isRelationalOnlyMock.mockReturnValue(true);
  canDeleteWebsiteMock.mockResolvedValue(true);
  deleteReplayMock.mockResolvedValue(3);

  const response = await DELETE(new Request(url, { method: 'DELETE' }), context);

  expect(response.status).toBe(200);
  await expect(response.json()).resolves.toEqual({ ok: true });
  expect(deleteReplayMock).toHaveBeenCalledWith('website-1', replayId);
});
