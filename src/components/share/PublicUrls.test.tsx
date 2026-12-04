import { useQuery } from '@tanstack/react-query';
import { act, type ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { BoardShareDialog } from '@/app/(main)/boards/[boardId]/BoardShareDialog';
import { BoardContext, type BoardContextValue } from '@/app/(main)/boards/BoardProvider';
import { LinkShareForm } from '@/app/(main)/links/[linkId]/LinkShareForm';
import { LinkContext } from '@/app/(main)/links/LinkProvider';
import { PixelShareForm } from '@/app/(main)/pixels/[pixelId]/PixelShareForm';
import { PixelContext } from '@/app/(main)/pixels/PixelProvider';
import { WebsiteReplaySettings } from '@/app/(main)/websites/[websiteId]/settings/WebsiteReplaySettings';
import { WebsiteShareForm } from '@/app/(main)/websites/[websiteId]/settings/WebsiteShareForm';
import { WebsiteTrackingCode } from '@/app/(main)/websites/[websiteId]/settings/WebsiteTrackingCode';
import { WebsiteContext } from '@/app/(main)/websites/WebsiteProvider';
import { ShareContext, type ShareData } from '@/app/share/ShareProvider';
import { type Config, ConfigContext } from '@/components/hooks/useConfig';
import type { Link, Pixel, Website } from '@/generated/prisma/client';
import { render, screen, within } from '@/test/render';

const { get, post, mutateAsync, shareQuery } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  mutateAsync: vi.fn(),
  shareQuery: {
    data: { data: [{ id: 'share-1', name: 'Campaign', slug: 'campaign' }] },
    isLoading: false,
  },
}));

vi.mock('@/components/hooks/useApi', () => ({ useApi: () => ({ get, post, useQuery }) }));
vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({ mutateAsync, touch: vi.fn(), toast: vi.fn(), isPending: false }),
}));
vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');
  return {
    ...actual,
    useWebsiteSharesQuery: () => shareQuery,
    useLinkSharesQuery: () => shareQuery,
    usePixelSharesQuery: () => shareQuery,
    useBoardSharesQuery: () => shareQuery,
    useDeleteQuery: () => ({ mutateAsync, isPending: false, error: null }),
    useSubscription: () => ({ cloudMode: false, hasFeature: () => true, isLoading: false }),
  };
});

const config = { cloudMode: false, trackerScriptName: 'measure.js, alternate.js' } as Config;
const website: Website = {
  id: 'website-1',
  name: 'Website',
  domain: 'website.example',
  teamId: 'team-a',
  userId: null,
  createdAt: null,
  updatedAt: null,
  deletedAt: null,
  resetAt: null,
  createdBy: null,
  recorderEnabled: true,
  replayConfig: { replayEnabled: true },
};
const link = { id: 'link-1', name: 'Link', teamId: 'team-a' } as Link;
const pixel = { id: 'pixel-1', name: 'Pixel', teamId: 'team-a' } as Pixel;
const boardContext = { board: { id: 'board-1', teamId: 'team-a' } } as BoardContextValue;

function Providers({
  children,
  websiteValue = website,
  share = null,
}: {
  children: ReactNode;
  websiteValue?: Website | null;
  share?: ShareData | null;
}) {
  return (
    <ConfigContext.Provider value={config}>
      <ShareContext.Provider value={share}>
        <WebsiteContext.Provider value={websiteValue}>
          <LinkContext.Provider value={link}>
            <PixelContext.Provider value={pixel}>
              <BoardContext.Provider value={boardContext}>{children}</BoardContext.Provider>
            </PixelContext.Provider>
          </LinkContext.Provider>
        </WebsiteContext.Provider>
      </ShareContext.Provider>
    </ConfigContext.Provider>
  );
}

beforeEach(() => {
  vi.stubEnv('basePath', '');
  config.trackerScriptName = 'measure.js, alternate.js';
  get.mockReset().mockImplementation(async path => {
    if (path === '/teams/team-a') return { id: 'team-a', publicUrl: 'https://public.example' };
    if (path === '/websites/website-1') return website;
    if (path === '/share/id/share-1')
      return { id: 'share-1', name: 'Campaign', slug: 'campaign', parameters: {} };
    throw new Error(`Unexpected request: ${path}`);
  });
  post.mockReset();
  mutateAsync.mockReset();
});

afterEach(() => vi.unstubAllEnvs());

test('the tracker snippet uses the owning team and its first script name with an explicit collection host', async () => {
  vi.stubEnv('basePath', '/analytics');
  config.trackerScriptName = '/custom/measure.js, alternate.js';
  get.mockResolvedValue({ id: 'team-a', publicUrl: 'https://public.example/analytics' });
  const { user } = render(
    <Providers>
      <WebsiteTrackingCode websiteId="website-1" />
    </Providers>,
    {
      route: '/teams/unrelated-team/websites/website-1/settings',
    },
  );

  const input = await screen.findByRole('textbox', { name: 'Tracking code' });
  expect((input as HTMLTextAreaElement).value).toBe(
    '<script defer src="https://public.example/analytics/custom/measure.js" data-website-id="website-1" data-host-url="https://public.example/analytics"></script>',
  );
  await user.click(screen.getByRole('button', { name: 'Copy' }));
  expect(await navigator.clipboard.readText()).toBe((input as HTMLTextAreaElement).value);
  expect(get).toHaveBeenCalledWith('/teams/team-a');
  expect(get).not.toHaveBeenCalledWith('/teams/unrelated-team');
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('the recorder snippet uses the same public collection host without changing recording settings', async () => {
  render(
    <Providers>
      <WebsiteReplaySettings websiteId="website-1" />
    </Providers>,
  );

  const input = await screen.findByRole('textbox', { name: 'Recorder code' });
  expect((input as HTMLTextAreaElement).value).toBe(
    '<script defer src="https://public.example/recorder.js" data-website-id="website-1" data-host-url="https://public.example"></script>',
  );
  expect(screen.getByRole('switch', { name: 'Replays' })).toBeChecked();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('rendering the recorder settings does not enable recording or generate a snippet when disabled', () => {
  render(
    <Providers websiteValue={{ ...website, replayConfig: {} }}>
      <WebsiteReplaySettings websiteId="website-1" />
    </Providers>,
  );

  expect(screen.getByRole('switch', { name: 'Replays' })).not.toBeChecked();
  expect(screen.queryByRole('textbox', { name: 'Recorder code' })).not.toBeInTheDocument();
  expect(mutateAsync).not.toHaveBeenCalled();
});

test('the standalone tracker snippet resolves the website owner before generating a URL', async () => {
  render(
    <Providers websiteValue={null}>
      <WebsiteTrackingCode websiteId="website-1" />
    </Providers>,
  );

  const input = await screen.findByRole('textbox', { name: 'Tracking code' });
  expect((input as HTMLTextAreaElement).value).toContain('https://public.example/measure.js');
  expect(get).toHaveBeenCalledWith('/websites/website-1');
  expect(get).toHaveBeenCalledWith('/teams/team-a');
});

test('an unchanged default preserves an absolute tracker URL and its existing tag format', async () => {
  config.trackerScriptName = 'https://cdn.example/tracker/custom.js?v=2, alternate.js';
  get.mockResolvedValue({ id: 'team-a', publicUrl: null });
  render(
    <Providers>
      <WebsiteTrackingCode websiteId="website-1" />
    </Providers>,
  );

  const input = await screen.findByRole('textbox', { name: 'Tracking code' });
  expect((input as HTMLTextAreaElement).value).toBe(
    '<script defer src="https://cdn.example/tracker/custom.js?v=2" data-website-id="website-1"></script>',
  );
});

test('a failed team lookup cannot expose or copy a default script URL', async () => {
  get.mockRejectedValue(new Error('Team unavailable'));
  render(
    <Providers>
      <WebsiteTrackingCode websiteId="website-1" />
    </Providers>,
  );

  expect(await screen.findByText('Something went wrong.')).toBeInTheDocument();
  expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
});

test('a public shared view does not fetch authenticated website or team preferences', async () => {
  render(
    <Providers share={{ slug: 'campaign', token: 'share-token' } as ShareData}>
      <WebsiteTrackingCode websiteId="website-1" />
    </Providers>,
    { route: '/share/campaign' },
  );

  expect(await screen.findByRole('textbox', { name: 'Tracking code' })).toBeInTheDocument();
  expect(get).not.toHaveBeenCalled();
});

test('a pending or failed team lookup cannot expose or copy a default share URL', async () => {
  let rejectTeam!: (error: Error) => void;
  get.mockImplementation(path => {
    if (path === '/teams/team-a') {
      return new Promise((_resolve, reject) => {
        rejectTeam = reject;
      });
    }
    if (path === '/share/id/share-1') {
      return Promise.resolve({ id: 'share-1', name: 'Campaign', slug: 'campaign', parameters: {} });
    }
    throw new Error(`Unexpected request: ${path}`);
  });
  const { user } = render(
    <Providers>
      <PixelShareForm pixelId="pixel-1" />
    </Providers>,
  );

  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Copy URL' })).not.toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Edit' }));
  const dialog = within(await screen.findByRole('dialog', { name: 'Share' }));
  expect(await dialog.findByRole('textbox', { name: 'Name' })).toHaveValue('Campaign');
  expect(dialog.queryByRole('textbox', { name: 'Share URL' })).not.toBeInTheDocument();
  await act(async () => rejectTeam(new Error('Team unavailable')));

  expect(await dialog.findByText('Something went wrong.')).toBeInTheDocument();
  expect(dialog.queryByRole('button', { name: 'Copy' })).not.toBeInTheDocument();
  expect(screen.queryByRole('link')).not.toBeInTheDocument();
  expect(post).not.toHaveBeenCalled();
});

test.each(['website', 'link', 'pixel', 'board'] as const)(
  '%s shares use the entity owner in the table and edit dialog',
  async type => {
    const forms = {
      website: <WebsiteShareForm websiteId="website-1" />,
      link: <LinkShareForm linkId="link-1" />,
      pixel: <PixelShareForm pixelId="pixel-1" />,
      board: <BoardShareDialog boardId="board-1" />,
    };
    const { user } = render(<Providers>{forms[type]}</Providers>, {
      route: '/teams/unrelated-team/settings',
    });

    const url = 'https://public.example/share/campaign';
    expect(await screen.findByRole('link', { name: url })).toHaveAttribute('href', url);
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Share' }));
    expect(await dialog.findByRole('textbox', { name: 'Share URL' })).toHaveValue(url);
    expect(get).toHaveBeenCalledWith('/teams/team-a');
    expect(get).not.toHaveBeenCalledWith('/teams/unrelated-team');
    expect(post).not.toHaveBeenCalled();
  },
);
