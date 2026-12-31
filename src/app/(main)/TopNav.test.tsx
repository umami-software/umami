import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, within } from '@/test/render';
import { TopNav } from './TopNav';

const mockPush = vi.fn();
const mockRenderUrl = vi.fn((path: string) => path);
const mockUseNavigation = vi.fn();
const mockUseMobile = vi.fn();
const mockWebsiteSelectProps = vi.fn();
const mockUseWebsiteQuery = vi.fn();
const mockUseTeamQuery = vi.fn();
const mockUseUserQuery = vi.fn();

vi.mock('@/components/hooks/useNavigation', () => ({
  useNavigation: () => mockUseNavigation(),
}));

vi.mock('@/components/hooks/useMobile', () => ({
  useMobile: () => mockUseMobile(),
}));

vi.mock('@/components/hooks/queries/useWebsiteQuery', () => ({
  useWebsiteQuery: (id?: string) => mockUseWebsiteQuery(id),
}));

vi.mock('@/components/hooks/queries/useTeamQuery', () => ({
  useTeamQuery: (id?: string) => mockUseTeamQuery(id),
}));

vi.mock('@/components/hooks/queries/useUserQuery', () => ({
  useUserQuery: (id?: string) => mockUseUserQuery(id),
}));

vi.mock('@/components/input/TeamsButton', () => ({
  TeamsButton: () => <div>TeamsButton</div>,
}));

vi.mock('@/components/input/WebsiteSelect', () => ({
  WebsiteSelect: (props: {
    includeTeams?: boolean;
    onChange: (value: string | number | null) => void;
  }) => {
    mockWebsiteSelectProps(props);
    const { onChange } = props;

    return (
      <>
        <button type="button" onClick={() => onChange(null)}>
          clear website
        </button>
        <button type="button" onClick={() => onChange('website-2')}>
          select website
        </button>
      </>
    );
  },
}));

vi.mock('@/components/input/LinkSelect', () => ({
  LinkSelect: () => <div>LinkSelect</div>,
}));

vi.mock('@/components/input/PixelSelect', () => ({
  PixelSelect: () => <div>PixelSelect</div>,
}));

vi.mock('@/components/input/BoardSelect', () => ({
  BoardSelect: () => <div>BoardSelect</div>,
}));

function setRoute(pathname: string, extra: Record<string, unknown> = {}) {
  const [, teamId] = pathname.match(/\/teams\/([a-f0-9-]+)/) || [];
  const [, websiteId] = pathname.match(/\/websites\/([a-f0-9-]+)/) || [];
  const [, linkId] = pathname.match(/\/links\/([a-f0-9-]+)/) || [];
  const [, pixelId] = pathname.match(/\/pixels\/([a-f0-9-]+)/) || [];
  const [, boardId] = pathname.match(/\/boards\/([a-f0-9-]+)/) || [];

  mockUseNavigation.mockReturnValue({
    pathname,
    query: {},
    websiteId,
    linkId,
    pixelId,
    boardId,
    teamId,
    router: {
      push: mockPush,
    },
    renderUrl: mockRenderUrl,
    updateParams: (params?: Record<string, string>) =>
      params?.view ? `${pathname}?view=${params.view}` : pathname,
    ...extra,
  });
}

beforeEach(() => {
  mockPush.mockReset();
  mockRenderUrl.mockClear();
  mockWebsiteSelectProps.mockClear();
  mockUseMobile.mockReturnValue({ breakpoint: 'lg', isMobile: false, isPhone: false });
  mockUseWebsiteQuery.mockReturnValue({ data: { id: 'website-1', name: 'My Site' } });
  mockUseTeamQuery.mockReturnValue({ data: { id: 'team-2', name: 'Marketing' } });
  mockUseUserQuery.mockReturnValue({ data: { id: 'user-1', username: 'alice' } });
  setRoute('/websites/0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10', {
    websiteId: 'website-1',
  });
});

test('does not navigate when the website select emits null', async () => {
  const { user } = render(<TopNav />);

  await user.click(screen.getByRole('button', { name: 'clear website' }));

  expect(mockRenderUrl).not.toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
});

test('navigates when the website select emits a website id', async () => {
  const { user } = render(<TopNav />);

  await user.click(screen.getByRole('button', { name: 'select website' }));

  expect(mockRenderUrl).toHaveBeenCalledWith('/websites/website-2', false);
  expect(mockPush).toHaveBeenCalledWith('/websites/website-2');
});

test('lists websites from all teams when no team is selected', () => {
  render(<TopNav />);

  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ teamId: undefined, includeTeams: true }),
  );
});

test('lists only the selected team websites inside a team', () => {
  setRoute('/teams/team-1/websites/website-1', { teamId: 'team-1', websiteId: 'website-1' });

  render(<TopNav />);

  expect(mockWebsiteSelectProps).toHaveBeenLastCalledWith(
    expect.objectContaining({ teamId: 'team-1', includeTeams: false }),
  );
  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute(
    'href',
    '/teams/team-1/websites',
  );
});

test('shows clickable Websites link and entity selector on website sidebar views without extra crumbs', () => {
  setRoute('/websites/website-1/funnels', { websiteId: 'website-1' });

  render(<TopNav />);

  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute('href', '/websites');
  expect(screen.getByRole('button', { name: 'select website' })).toBeInTheDocument();
  expect(screen.queryByText(/funnels/i)).not.toBeInTheDocument();
});

test('keeps the website select dropdown on website settings and metrics', () => {
  setRoute('/websites/website-1/settings', { websiteId: 'website-1' });
  const { unmount } = render(<TopNav />);

  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute('href', '/websites');
  expect(screen.getByRole('button', { name: 'select website' })).toBeInTheDocument();
  expect(screen.getByText(/^settings$/i).closest('[aria-current="page"]')).toBeInTheDocument();
  unmount();

  setRoute('/websites/website-1/metrics', {
    websiteId: 'website-1',
    query: { view: 'browser', date: '24h' },
  });
  render(<TopNav />);

  expect(screen.getByRole('button', { name: 'select website' })).toBeInTheDocument();
  expect(screen.getByText(/browser/i).closest('[aria-current="page"]')).toBeInTheDocument();
});

test('shows full drill-down breadcrumb with website selector on error issue page', () => {
  setRoute('/websites/website-1/errors/issue-1', { websiteId: 'website-1' });

  render(<TopNav />);

  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute('href', '/websites');
  expect(screen.getByRole('button', { name: 'select website' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /errors/i })).toHaveAttribute(
    'href',
    '/websites/website-1/errors',
  );
  expect(screen.getByText(/^issue$/i).closest('[aria-current="page"]')).toBeInTheDocument();
});

test('keeps entity selector on link edit and board design pages', () => {
  setRoute('/links/link-1/edit', { linkId: 'link-1' });
  const { unmount } = render(<TopNav />);

  expect(screen.getByRole('link', { name: /links/i })).toHaveAttribute('href', '/links');
  expect(screen.getByText('LinkSelect')).toBeInTheDocument();
  expect(screen.getByText(/^edit$/i).closest('[aria-current="page"]')).toBeInTheDocument();
  unmount();

  setRoute('/boards/board-1/design', { boardId: 'board-1' });
  render(<TopNav />);

  expect(screen.getByRole('link', { name: /boards/i })).toHaveAttribute('href', '/boards');
  expect(screen.getByText('BoardSelect')).toBeInTheDocument();
  expect(screen.getByText(/^design$/i).closest('[aria-current="page"]')).toBeInTheDocument();
});

test('does not prefix settings or admin detail links with the detail team id', () => {
  setRoute('/settings/teams/a1b2c3d4-0000-0000-0000-000000000001');
  const { unmount } = render(<TopNav />);

  expect(screen.getByRole('link', { name: /^settings$/i })).toHaveAttribute(
    'href',
    '/settings/preferences',
  );
  expect(screen.getByRole('link', { name: /^teams$/i })).toHaveAttribute('href', '/settings/teams');
  expect(screen.getByText('Marketing').closest('[aria-current="page"]')).toBeInTheDocument();
  unmount();

  setRoute('/admin/websites/a1b2c3d4-0000-0000-0000-000000000002');
  render(<TopNav />);

  expect(screen.getByRole('link', { name: /^admin$/i })).toHaveAttribute('href', '/admin/users');
  expect(screen.getByRole('link', { name: /^websites$/i })).toHaveAttribute(
    'href',
    '/admin/websites',
  );
  expect(screen.getByText('My Site').closest('[aria-current="page"]')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'select website' })).not.toBeInTheDocument();
});

// Phones can't fit a long trail on one row, so it splits over two rows instead of hiding crumbs.
test('shows the full trail over two rows on phone drill-down pages', () => {
  mockUseMobile.mockReturnValue({ breakpoint: 'base', isMobile: true, isPhone: true });
  setRoute('/websites/website-1/errors/issue-1', { websiteId: 'website-1' });

  render(<TopNav />);

  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute('href', '/websites');
  expect(screen.getByRole('button', { name: 'select website' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /errors/i })).toHaveAttribute(
    'href',
    '/websites/website-1/errors',
  );
  expect(screen.getByText(/^issue$/i).closest('[aria-current="page"]')).toBeInTheDocument();
  expect(screen.getAllByRole('list')).toHaveLength(2);
});

// The website selector next to the Websites link overflowed a phone screen, so the selector
// starts a second row and nothing is hidden.
test('puts the website selector on a second row on a phone website page', () => {
  mockUseMobile.mockReturnValue({ breakpoint: 'base', isMobile: true, isPhone: true });

  render(<TopNav />);

  const [firstRow, secondRow] = screen.getAllByRole('list');

  expect(within(firstRow).getByRole('link', { name: /websites/i })).toHaveAttribute(
    'href',
    '/websites',
  );
  expect(within(secondRow).getByRole('button', { name: 'select website' })).toBeInTheDocument();
});

test('keeps the trail on one row on desktop', () => {
  render(<TopNav />);

  expect(screen.getAllByRole('list')).toHaveLength(1);
});
