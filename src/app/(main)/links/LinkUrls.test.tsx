import { useQuery } from '@tanstack/react-query';
import { act } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import type { Link } from '@/generated/prisma/client';
import { render, screen, waitFor } from '@/test/render';
import { LinkHeader } from './[linkId]/LinkHeader';
import { LinkEditForm } from './LinkEditForm';
import { LinkContext } from './LinkProvider';
import { LinksTable } from './LinksTable';

const { get, mutateAsync, linkQuery } = vi.hoisted(() => ({
  get: vi.fn(),
  mutateAsync: vi.fn(),
  linkQuery: {
    data: undefined as Link | undefined,
    isLoading: false,
    error: null as Error | null,
  },
}));

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutateAsync, touch: vi.fn(), toast: vi.fn() }),
}));
vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useLinkQuery: () => linkQuery,
    useLinkListChartsQuery: () => ({ data: { data: {} }, isLoading: false }),
  };
});

const config = { linksUrl: 'https://default.example/q' } as Config;
const link = {
  id: 'link-1',
  name: 'Summer campaign',
  slug: 'summer',
  url: 'https://destination.example/summer',
  teamId: 'team-a',
  userId: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
  deletedAt: null,
} as Link;

beforeEach(() => {
  get.mockReset().mockResolvedValue({ id: 'team-a', publicUrl: 'https://brand.example' });
  mutateAsync.mockReset();
  linkQuery.data = undefined;
  linkQuery.isLoading = false;
  linkQuery.error = null;
});

test('the creation form generates and copies the root link override independently of pixels', async () => {
  get.mockResolvedValue({
    id: 'team-a',
    publicUrl: 'https://analytics.example',
    linksUrl: 'https://example.com',
    pixelsUrl: 'https://pixel.example.com/p',
  });
  const { user } = render(
    <ConfigContext.Provider value={config}>
      <LinkEditForm teamId="team-a" />
    </ConfigContext.Provider>,
  );

  const input = await screen.findByRole('textbox', { name: 'Link' });
  expect((input as HTMLInputElement).value).toMatch(/^https:\/\/example\.com\/[\w-]+$/);
  await user.click(screen.getByRole('button', { name: 'Copy' }));
  expect(await navigator.clipboard.readText()).toBe((input as HTMLInputElement).value);
  expect(get).toHaveBeenCalledWith('/teams/team-a');
});

test('editing an existing link uses its owning team instead of the route team', async () => {
  linkQuery.data = link;
  render(
    <ConfigContext.Provider value={config}>
      <LinkEditForm linkId="link-1" teamId="unrelated-route-team" />
    </ConfigContext.Provider>,
    { route: '/links/link-1/edit' },
  );

  await waitFor(() => {
    expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue(
      'https://brand.example/q/summer',
    );
  });
  expect(get).toHaveBeenCalledWith('/teams/team-a');
  expect(get).not.toHaveBeenCalledWith('/teams/unrelated-route-team');
});

test('the link list and detail action use the same team URL without loading it', async () => {
  render(
    <ConfigContext.Provider value={config}>
      <LinkContext.Provider value={link}>
        <LinkHeader />
      </LinkContext.Provider>
      <LinksTable data={[link]} showActions={false} />
    </ConfigContext.Provider>,
    { route: '/links/link-1' },
  );

  expect(await screen.findByRole('button', { name: 'View' })).toHaveAttribute(
    'href',
    'https://brand.example/q/summer',
  );
  expect(screen.getByRole('link', { name: 'https://brand.example/q/summer' })).toHaveAttribute(
    'href',
    'https://brand.example/q/summer',
  );
  expect(get.mock.calls.every(([url]) => url === '/teams/team-a')).toBe(true);
});

test('the link form waits for the team preference before exposing a copyable URL', async () => {
  let resolveTeam: (team: object) => void;
  get.mockReturnValue(
    new Promise(resolve => {
      resolveTeam = resolve;
    }),
  );
  render(
    <ConfigContext.Provider value={config}>
      <LinkEditForm teamId="team-a" />
    </ConfigContext.Provider>,
  );

  expect(screen.queryByRole('textbox', { name: 'Link' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  await act(async () => resolveTeam({ id: 'team-a', publicUrl: 'https://brand.example' }));
  const input = await screen.findByRole('textbox', { name: 'Link' });
  expect((input as HTMLInputElement).value).toContain('https://brand.example/q/');
});

test('a failed team query cannot expose a default link URL or save the form', async () => {
  get.mockRejectedValue(new Error('Team could not be loaded.'));
  render(
    <ConfigContext.Provider value={config}>
      <LinkEditForm teamId="team-a" />
    </ConfigContext.Provider>,
  );

  expect(await screen.findByText('Team could not be loaded.')).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: 'Link' })).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
});

test('the link form rejects its generated team URL as its own destination', async () => {
  linkQuery.data = link;
  const { user } = render(
    <ConfigContext.Provider value={config}>
      <LinkEditForm linkId="link-1" />
    </ConfigContext.Provider>,
  );

  const destination = await screen.findByRole('textbox', { name: 'Destination URL' });
  await user.clear(destination);
  await user.type(destination, 'https://brand.example/q/summer');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Invalid URL');
  expect(mutateAsync).not.toHaveBeenCalled();
});
