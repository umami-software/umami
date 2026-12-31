import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canUpdatePixel } from '@/permissions';
import { updatePixel } from '@/queries/prisma';
import { POST } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canDeletePixel: vi.fn(),
  canUpdatePixel: vi.fn(),
  canViewPixel: vi.fn(),
}));

vi.mock('@/queries/prisma', () => ({
  deletePixel: vi.fn(),
  getPixel: vi.fn(),
  updatePixel: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const canUpdatePixelMock = vi.mocked(canUpdatePixel);
const updatePixelMock = vi.mocked(updatePixel);

beforeEach(() => {
  parseRequestMock.mockReset();
  canUpdatePixelMock.mockReset();
  updatePixelMock.mockReset();
});

// The form translates the error code, so a generic 400 would show only "Bad request".
test('POST answers 400 when the slug is already taken', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: { slug: 'abcdefgh' },
    error: undefined,
  });
  canUpdatePixelMock.mockResolvedValue(true);
  updatePixelMock.mockRejectedValue(new Error('Unique constraint failed on the fields: (`slug`)'));

  const response = await POST(
    new Request('http://localhost/api/pixels/pixel-1', { method: 'POST' }),
    { params: Promise.resolve({ pixelId: 'pixel-1' }) },
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({
    error: { code: 'duplicate-slug', message: 'That slug is already taken.' },
  });
});

test('POST still answers 500 for other update errors', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: { slug: 'abcdefgh' },
    error: undefined,
  });
  canUpdatePixelMock.mockResolvedValue(true);
  updatePixelMock.mockRejectedValue(new Error('connection lost'));
  vi.spyOn(console, 'log').mockImplementation(() => {});

  const response = await POST(
    new Request('http://localhost/api/pixels/pixel-1', { method: 'POST' }),
    { params: Promise.resolve({ pixelId: 'pixel-1' }) },
  );

  expect(response.status).toBe(500);
});
