import type { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ShareContext, ShareProvider } from '@/app/share/ShareProvider';
import { ENTITY_TYPE } from '@/lib/constants';
import { setShareData } from '@/store/app';
import { getTestRouter, resetTestNavigation } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { SharePage } from './SharePage';

const mockShare = vi.hoisted(() => ({
  slug: 'slug',
  shareId: 'share-1',
  shareType: 1,
  websiteId: 'website-1',
  token: 'share-token',
  parameters: {
    events: true,
    sessions: true,
  },
}));

const initTheme = vi.fn();

vi.mock('@umami/react-zen', async importOriginal => {
  const actual = await importOriginal<typeof import('@umami/react-zen')>();

  return {
    ...actual,
    useTheme: () => ({
      initTheme,
    }),
  };
});

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useShareTokenQuery: () => ({
      share: mockShare,
      data: mockShare,
      isLoading: false,
      isFetching: false,
    }),
  };
});

vi.mock('@/app/(main)/websites/[websiteId]/events/EventsPage', () => ({
  EventsPage: () => <div>events page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/events/activity/EventsActivityPage', () => ({
  EventsActivityPage: () => <div>events activity page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/events/properties/EventsPropertiesPage', () => ({
  EventsPropertiesPage: () => <div>events properties page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/sessions/SessionsPage', () => ({
  SessionsPage: () => <div>sessions page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/sessions/properties/SessionsPropertiesPage', () => ({
  SessionsPropertiesPage: () => <div>sessions properties page</div>,
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteHeader', () => ({
  WebsiteHeader: () => <div>website header</div>,
}));

vi.mock('@/app/(main)/websites/WebsiteProvider', () => ({
  WebsiteProvider: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/common/PageBody', () => ({
  PageBody: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

vi.mock('@/components/input/MobileMenuButton', () => ({
  MobileMenuButton: ({
    children,
  }: {
    children: ReactNode | ((props: { close: () => void }) => ReactNode);
  }) => <div>{typeof children === 'function' ? children({ close: () => {} }) : children}</div>,
}));

vi.mock('@/app/(main)/links/[linkId]/metrics/LinkMetricsPage', () => ({
  LinkMetricsPage: () => <div>link metrics</div>,
}));
vi.mock('@/app/(main)/pixels/[pixelId]/metrics/PixelMetricsPage', () => ({
  PixelMetricsPage: () => <div>pixel metrics</div>,
}));

describe('SharePage', () => {
  beforeEach(() => {
    resetTestNavigation();
    initTheme.mockReset();
    setShareData(mockShare, { token: mockShare.token });
  });

  test.each(['', '/overview', '/metrics', '/unknown', '/example.org/metrics'])(
    'redirects %s straight to the first enabled section without rendering the overview',
    path => {
      render(
        <ShareProvider slug="slug">
          <SharePage />
        </ShareProvider>,
        {
          route: `/share/slug${path}?date=7day&search=old&page=3`,
        },
      );
      expect(getTestRouter().replace).toHaveBeenCalledWith('/share/slug/events?date=7day');
      expect(screen.queryByText('website header')).not.toBeInTheDocument();
    },
  );

  test.each(['metrics', 'overview', 'events'])(
    'redirects unsupported board path %s to the root',
    path => {
      render(
        <ShareContext.Provider
          value={{ ...mockShare, shareType: ENTITY_TYPE.board, boardId: 'board-1', parameters: {} }}
        >
          <SharePage />
        </ShareContext.Provider>,
        { route: `/share/slug/${path}` },
      );
      expect(getTestRouter().replace).toHaveBeenCalledWith('/share/slug');
    },
  );

  test.each([
    [{ shareType: ENTITY_TYPE.link, linkId: 'link-1' }, 'link metrics'],
    [{ shareType: ENTITY_TYPE.pixel, pixelId: 'pixel-1' }, 'pixel metrics'],
  ] as const)('keeps entity metrics available for %o', (entity, text) => {
    render(
      <ShareContext.Provider value={{ ...mockShare, ...entity, parameters: {} }}>
        <SharePage />
      </ShareContext.Provider>,
      { route: '/share/slug/metrics' },
    );
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(getTestRouter().replace).not.toHaveBeenCalled();
  });

  test('renders an allowed website share route', () => {
    render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route: '/share/slug/example.org/events?date=7day&search=old&page=4' },
    );

    // Both mobile and desktop menus select the domain-prefixed route.
    const links = screen.getAllByRole('button', { name: 'Activity' });
    expect(links).toHaveLength(2);
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/share/slug/events/activity?date=7day');
    }
    expect(screen.queryByText('Funnels')).not.toBeInTheDocument();
    expect(screen.getByText('website header')).toBeInTheDocument();
    expect(screen.getByText('events page')).toBeInTheDocument();
    expect(initTheme).toHaveBeenCalled();
  });

  test.each([
    ['/share/slug/events/activity', 'events activity page'],
    ['/share/slug/events/properties', 'events properties page'],
    ['/share/slug/sessions', 'sessions page'],
    ['/share/slug/sessions/properties', 'sessions properties page'],
  ])('renders the sub-page at %s', (route, text) => {
    render(
      <ShareProvider slug="slug">
        <SharePage />
      </ShareProvider>,
      { route },
    );

    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
