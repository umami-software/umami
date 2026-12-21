import { SidebarProvider } from '@umami/react-zen';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ConfigContext } from '@/components/hooks/useConfig';
import { getConfig } from '@/lib/config';
import { setUser } from '@/store/app';
import { render, screen } from '@/test/render';
import { SideNav } from './SideNav';

const mockUseNavigation = vi.fn();

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();
  return {
    ...actual,
    useNavigation: () => mockUseNavigation(),
  };
});

vi.mock('@/components/input/UserButton', () => ({
  UserButton: () => null,
}));

function navigateTo(pathname: string, extra: Record<string, unknown> = {}) {
  mockUseNavigation.mockReturnValue({
    pathname,
    websiteId: undefined,
    teamId: undefined,
    renderUrl: (path: string) => path,
    ...extra,
  });
}

function renderSideNav(route?: string) {
  return render(
    <ConfigContext.Provider value={getConfig()}>
      <SidebarProvider>
        <SideNav />
      </SidebarProvider>
    </ConfigContext.Provider>,
    { route },
  );
}

beforeEach(() => {
  vi.stubEnv('CLOUD_MODE', undefined);
  vi.stubEnv('ENABLE_SETTINGS', undefined);
  navigateTo('/websites');
});

afterEach(() => {
  setUser(null);
  vi.unstubAllEnvs();
});

test('marks the current section as active', () => {
  renderSideNav();

  expect(screen.getByRole('link', { name: /websites/i })).toHaveAttribute('data-active');
  expect(screen.getByRole('link', { name: /boards/i })).not.toHaveAttribute('data-active');
});

test('hides the dashboard link inside a team', () => {
  navigateTo('/teams/team-1/websites', { teamId: 'team-1' });

  renderSideNav();

  expect(screen.queryByRole('link', { name: /dashboard/i })).not.toBeInTheDocument();
});

test('shows settings navigation with a way back and no footer Settings shortcut', () => {
  navigateTo('/settings/security');

  renderSideNav('/settings/security');

  expect(screen.getByRole('link', { name: /^websites$/i })).toHaveAttribute('href', '/websites');
  expect(screen.getByRole('link', { name: /security/i })).toHaveAttribute('data-active');
  expect(screen.queryByRole('link', { name: /^profile$/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /^settings$/i })).not.toBeInTheDocument();
});

test('links the logo back to the workspace websites list', () => {
  renderSideNav();
  expect(screen.getByRole('link', { name: /umami/i })).toHaveAttribute('href', '/websites');
});

test('keeps admin navigation active on admin website detail routes', () => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  navigateTo(`/admin/websites/${websiteId}`, { websiteId });

  renderSideNav(`/admin/websites/${websiteId}`);

  expect(screen.getByRole('link', { name: /^users$/i })).toHaveAttribute('href', '/admin/users');
  expect(screen.queryByRole('link', { name: /^funnels$/i })).not.toBeInTheDocument();
});

test('shows Installation under admin navigation instead of settings navigation', () => {
  setUser({ isAdmin: true });
  navigateTo('/settings/security');

  const { unmount } = renderSideNav('/settings/security');

  expect(screen.queryByRole('link', { name: 'Installation' })).not.toBeInTheDocument();
  unmount();

  navigateTo('/admin/installation');
  renderSideNav('/admin/installation');

  const link = screen.getByRole('link', { name: 'Installation' });
  expect(link).toHaveAttribute('href', '/admin/installation');
  expect(link).toHaveAttribute('data-active');
});

test('collapses to icons when toggled', async () => {
  const { user } = renderSideNav();

  expect(screen.getByText('umami')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /toggle sidebar/i }));

  expect(screen.queryByText('umami')).not.toBeInTheDocument();
});

test('shows a settings link in the footer', () => {
  renderSideNav();

  expect(screen.getByRole('link', { name: /^settings$/i })).toHaveAttribute('href', '/settings');
});

test('links to Cloud Settings by default in Cloud mode', () => {
  vi.stubEnv('CLOUD_MODE', '1');
  vi.stubEnv('cloudUrl', 'https://cloud.example.com');

  renderSideNav();

  expect(screen.getByRole('link', { name: /^settings$/i })).toHaveAttribute(
    'href',
    'https://cloud.example.com/settings',
  );
});

test('links to local Settings when enabled in Cloud mode', () => {
  vi.stubEnv('CLOUD_MODE', '1');
  vi.stubEnv('ENABLE_SETTINGS', '1');

  renderSideNav();

  expect(screen.getByRole('link', { name: /^settings$/i })).toHaveAttribute('href', '/settings');
});

test('shows the API keys link and hides the Settings shortcut on a local Settings page in Cloud mode', () => {
  vi.stubEnv('CLOUD_MODE', '1');
  vi.stubEnv('ENABLE_SETTINGS', '1');
  navigateTo('/settings/security');

  renderSideNav('/settings/security');

  expect(screen.queryByRole('link', { name: /^settings$/i })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /api keys/i })).toHaveAttribute(
    'href',
    '/settings/api-keys',
  );
});

test('shows the metrics, with a way back to the overview, on the metrics page', () => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}/metrics`;

  navigateTo(path, { websiteId });

  renderSideNav(`${path}?view=browser&date=24h`);

  // Back keeps the date but drops the metric.
  expect(screen.getByRole('link', { name: /^overview$/i })).toHaveAttribute(
    'href',
    `/websites/${websiteId}?date=24h`,
  );
  expect(screen.getByRole('link', { name: /browser/i })).toHaveAttribute('data-active');
  expect(screen.queryByRole('link', { name: /funnels/i })).not.toBeInTheDocument();
});

test('expands Sessions in the sidebar to reveal Activity and Properties links', async () => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}`;

  navigateTo(path, { websiteId });

  const { user } = renderSideNav(path);

  expect(screen.queryByRole('link', { name: /properties/i })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /sessions/i }));

  expect(screen.getByRole('link', { name: /activity/i })).toHaveAttribute(
    'href',
    `/websites/${websiteId}/sessions`,
  );
  expect(screen.getByRole('link', { name: /properties/i })).toHaveAttribute(
    'href',
    `/websites/${websiteId}/sessions/properties`,
  );
});

test.each([
  { suffix: '/sessions', activeLabel: /activity/i },
  { suffix: '/sessions/properties', activeLabel: /properties/i },
])('auto-expands Sessions and marks $activeLabel active on $suffix', ({ suffix, activeLabel }) => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}${suffix}`;

  navigateTo(path, { websiteId });

  renderSideNav(path);

  expect(screen.getByRole('link', { name: activeLabel })).toHaveAttribute('data-active');
});

test('expands Ads in the sidebar to reveal Overview, Campaigns and Conversions in Cloud mode', async () => {
  vi.stubEnv('CLOUD_MODE', '1');
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}`;

  navigateTo(path, { websiteId });

  const { user } = renderSideNav(path);

  expect(screen.queryByRole('link', { name: /campaigns/i })).not.toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: /^ads$/i }));

  expect(screen.getByRole('link', { name: /campaigns/i })).toHaveAttribute(
    'href',
    `/websites/${websiteId}/google-ads/campaigns`,
  );
  expect(screen.getByRole('link', { name: /conversions/i })).toHaveAttribute(
    'href',
    `/websites/${websiteId}/google-ads/conversions`,
  );
});

test.each([
  { suffix: '/google-ads', activeLabel: /^overview$/i },
  { suffix: '/google-ads/campaigns', activeLabel: /^campaigns$/i },
  { suffix: '/google-ads/conversions', activeLabel: /^conversions$/i },
])('auto-expands Ads and marks $activeLabel active on $suffix', ({ suffix, activeLabel }) => {
  vi.stubEnv('CLOUD_MODE', '1');
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}${suffix}`;

  navigateTo(path, { websiteId });

  renderSideNav(path);

  const matchingLinks = screen.getAllByRole('link', { name: activeLabel });
  expect(matchingLinks.some(link => link.hasAttribute('data-active'))).toBe(true);
});

test('highlights Teams in settings sidebar on team detail subpages', () => {
  const teamId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/settings/teams/${teamId}`;

  navigateTo(path);
  renderSideNav(path);

  const teamsLink = screen.getByRole('link', { name: /^teams$/i });
  expect(teamsLink).toHaveAttribute('href', '/settings/teams');
  expect(teamsLink).toHaveAttribute('data-active');
});

test('highlights Teams in admin sidebar on admin team detail subpages', () => {
  const teamId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/admin/teams/${teamId}`;

  navigateTo(path);
  renderSideNav(path);

  expect(screen.getByRole('link', { name: /^teams$/i })).toHaveAttribute('data-active');
});

test.each([
  { suffix: '/errors/issue-1', activeLabel: /^errors$/i },
  { suffix: '/replays/replay-1', activeLabel: /^replays$/i },
  { suffix: '/sessions/session-1', activeLabel: /^activity$/i },
])('highlights the parent item on website detail subpage $suffix', ({ suffix, activeLabel }) => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}${suffix}`;

  navigateTo(path, { websiteId });
  renderSideNav(path);

  expect(screen.getByRole('link', { name: activeLabel })).toHaveAttribute('data-active');
});

test('does not highlight Overview on website settings subpage', () => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}/settings`;

  navigateTo(path, { websiteId });
  renderSideNav(path);

  expect(screen.getByRole('link', { name: /^overview$/i })).not.toHaveAttribute('data-active');
});

test('highlights a collapsed nav group button when one of its children is active', async () => {
  const websiteId = '0f9a3c2e-1b4d-4e8a-9c7f-2d6b5a4e3f10';
  const path = `/websites/${websiteId}/sessions/session-1`;

  navigateTo(path, { websiteId });
  const { user } = renderSideNav(path);

  const sessionsButton = screen.getByRole('button', { name: /^sessions$/i });
  expect(sessionsButton).not.toHaveAttribute('data-active');

  await user.click(sessionsButton);

  expect(sessionsButton).toHaveAttribute('data-active');
});
