import { useQuery } from '@tanstack/react-query';
import { beforeEach, expect, test, vi } from 'vitest';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import type { Pixel } from '@/generated/prisma/client';
import { render, screen, waitFor } from '@/test/render';
import { PixelHeader } from './[pixelId]/PixelHeader';
import { PixelEditForm } from './PixelEditForm';
import { PixelContext } from './PixelProvider';
import { PixelsTable } from './PixelsTable';

const { get, pixelQuery } = vi.hoisted(() => ({
  get: vi.fn(),
  pixelQuery: {
    data: undefined as Pixel | undefined,
    isLoading: false,
    error: null as Error | null,
  },
}));

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutateAsync: vi.fn(), touch: vi.fn(), toast: vi.fn() }),
}));
vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    usePixelQuery: () => pixelQuery,
    usePixelListChartsQuery: () => ({ data: { data: {} }, isLoading: false }),
  };
});

const config = { pixelsUrl: 'https://default.example/p' } as Config;
const pixel = {
  id: 'pixel-1',
  name: 'Newsletter',
  slug: 'newsletter',
  teamId: 'team-a',
  userId: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  deletedAt: null,
} as Pixel;

beforeEach(() => {
  get.mockReset().mockResolvedValue({ id: 'team-a', publicUrl: 'https://brand.example' });
  pixelQuery.data = undefined;
  pixelQuery.isLoading = false;
  pixelQuery.error = null;
});

test('the creation form generates and copies the dedicated pixel override independently of links', async () => {
  get.mockResolvedValue({
    id: 'team-a',
    publicUrl: 'https://analytics.example',
    linksUrl: 'https://example.com',
    pixelsUrl: 'https://pixel.example.com/p',
  });
  const { user } = render(
    <ConfigContext.Provider value={config}>
      <PixelEditForm teamId="team-a" />
    </ConfigContext.Provider>,
  );

  const input = await screen.findByRole('textbox', { name: 'Link' });
  expect((input as HTMLInputElement).value).toMatch(/^https:\/\/pixel\.example\.com\/p\/[\w-]+$/);
  await user.click(screen.getByRole('button', { name: 'Copy' }));

  expect(await navigator.clipboard.readText()).toBe((input as HTMLInputElement).value);
  expect(get).toHaveBeenCalledWith('/teams/team-a');
});

test('editing an existing pixel uses its team even outside a team route', async () => {
  pixelQuery.data = pixel;
  render(
    <ConfigContext.Provider value={config}>
      <PixelEditForm pixelId="pixel-1" teamId="unrelated-route-team" />
    </ConfigContext.Provider>,
    { route: '/pixels/pixel-1/edit' },
  );

  await waitFor(() => {
    expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue(
      'https://brand.example/p/newsletter',
    );
  });
  expect(get).toHaveBeenCalledWith('/teams/team-a');
  expect(get).not.toHaveBeenCalledWith('/teams/unrelated-route-team');
});

test('the pixel list and detail action use the same team URL without collecting a view', async () => {
  render(
    <ConfigContext.Provider value={config}>
      <PixelContext.Provider value={pixel}>
        <PixelHeader />
      </PixelContext.Provider>
      <PixelsTable data={[pixel]} showActions={false} />
    </ConfigContext.Provider>,
    { route: '/pixels/pixel-1' },
  );

  expect(await screen.findByRole('button', { name: 'View' })).toHaveAttribute(
    'href',
    'https://brand.example/p/newsletter',
  );
  expect(screen.getByRole('link', { name: 'https://brand.example/p/newsletter' })).toHaveAttribute(
    'href',
    'https://brand.example/p/newsletter',
  );
  expect(get.mock.calls.every(([url]) => url === '/teams/team-a')).toBe(true);
});

test('a failed team query shows an error and cannot copy or open a default pixel URL', async () => {
  get.mockRejectedValue(new Error('Team could not be loaded.'));
  render(
    <ConfigContext.Provider value={config}>
      <PixelEditForm teamId="team-a" />
    </ConfigContext.Provider>,
  );

  expect(await screen.findByText('Team could not be loaded.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});
