import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, userEvent } from '@/test/render';
import { RealtimePage } from './RealtimePage';

const queryState = vi.hoisted(() => ({
  data: undefined as any,
  isLoading: false,
  isFetching: false,
  error: null as Error | null,
}));

vi.mock('@/components/hooks/queries/useRealtimeQuery', () => ({
  useRealtimeQuery: () => queryState,
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useRealtimeQuery: () => queryState,
  useWebsite: () => ({ id: 'site-1', domain: 'example.com' }),
  useTimezone: () => ({
    timezone: 'UTC',
    formatTimezoneDate: (_date: string, fmt: string) =>
      fmt === 'pp' ? '10:15:00 AM' : 'Jan 1, 2026',
  }),
  useCountryNames: () => ({ countryNames: { US: 'United States' } }),
}));

vi.mock('@/components/metrics/RealtimeChart', () => ({
  RealtimeChart: ({ chartType, loading }: { chartType?: string; loading?: boolean }) => (
    <div data-test="realtime-chart">
      {chartType ?? 'bar'} {loading ? 'loading' : 'ready'}
    </div>
  ),
}));

vi.mock('@/components/metrics/WorldMap', () => ({
  WorldMap: ({ data }: { data?: unknown[] }) => (
    <div data-test="world-map">{data?.length ?? 0} countries</div>
  ),
}));

vi.mock('@/app/(main)/websites/[websiteId]/sessions/SessionModal', () => ({
  SessionModal: () => null,
}));

// react-window relies on ResizeObserver measurements that jsdom doesn't compute.
vi.mock('react-window', () => ({
  List: ({ rowComponent: RowComponent, rowCount, rowProps }: any) => (
    <div data-test="virtual-list">
      {Array.from({ length: rowCount }, (_, index) => (
        <RowComponent key={index} index={index} style={{}} {...rowProps} />
      ))}
    </div>
  ),
}));

const NOW = Date.UTC(2026, 0, 1, 10, 15, 0);

beforeEach(() => {
  queryState.isLoading = false;
  queryState.isFetching = false;
  queryState.error = null;
  queryState.data = {
    timestamp: NOW,
    totals: { views: 1500, visitors: 42, events: 8, countries: 3 },
    series: { views: [], visitors: [] },
    urls: { '/pricing': 12 },
    referrers: { 'google.com': 9 },
    countries: { US: 30 },
    events: [
      {
        __type: 'pageview',
        sessionId: 'sess-1',
        urlPath: '/pricing',
        hostname: 'example.com',
        createdAt: new Date(NOW - 60_000).toISOString(),
      },
      {
        __type: 'session',
        sessionId: 'sess-2',
        country: 'US',
        browser: 'chrome',
        os: 'Mac OS',
        device: 'desktop',
        firstAt: new Date(NOW - 600_000).toISOString(),
        createdAt: new Date(NOW - 600_000).toISOString(),
      },
    ],
  };
});

test('renders metrics, chart type toggle, activity log, and breakdown sections', async () => {
  const user = userEvent.setup();

  render(<RealtimePage websiteId="site-1" />);

  expect(screen.getByText('1.50k')).toBeInTheDocument();
  expect(screen.getByText('42')).toBeInTheDocument();
  expect(screen.getByTestId('realtime-chart')).toHaveTextContent('bar ready');

  await user.click(screen.getByRole('button', { name: 'Line chart' }));
  expect(screen.getByTestId('realtime-chart')).toHaveTextContent('line ready');

  expect(screen.getByRole('heading', { name: 'Activity' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Pages' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Referrers' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Countries' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Map' })).toBeInTheDocument();

  // Active indicator for recent session
  expect(screen.getAllByRole('img', { name: 'Online' })).toHaveLength(1);
  expect(document.querySelectorAll('[data-testid="realtime-active-indicator"]')).toHaveLength(1);

  // Referrer uses https:// link, countries use mapped name, map receives data
  expect(screen.getByRole('link', { name: 'google.com' })).toHaveAttribute(
    'href',
    'https://google.com',
  );
  expect(screen.getAllByText('United States')).toHaveLength(2);
  expect(screen.getByTestId('world-map')).toHaveTextContent('1 countries');
});

test('filters realtime activity by type and formatted OS search', async () => {
  const user = userEvent.setup();

  render(<RealtimePage websiteId="site-1" />);

  await user.type(screen.getByPlaceholderText('Search'), 'macos');
  expect(screen.getByText(/macOS/)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: '/pricing', hidden: false })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Events' }));
  expect(screen.getByText('No results found.')).toBeInTheDocument();
});

test('renders per-section loading states on initial load without flashing on background fetch', () => {
  queryState.data = undefined;
  queryState.isLoading = true;

  const { rerender } = render(<RealtimePage websiteId="site-1" />);

  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(4);
  expect(screen.getByTestId('realtime-chart')).toHaveTextContent('loading');

  // Background poll (isFetching=true, isLoading=false) keeps data visible without skeletons
  queryState.data = {
    timestamp: NOW,
    totals: { views: 10, visitors: 5, events: 1, countries: 1 },
    series: { views: [], visitors: [] },
    urls: {},
    referrers: {},
    countries: {},
    events: [],
  };
  queryState.isLoading = false;
  queryState.isFetching = true;

  rerender(<RealtimePage websiteId="site-1" />);

  expect(screen.queryByTestId('metric-skeleton')).not.toBeInTheDocument();
  expect(screen.getByTestId('realtime-chart')).toHaveTextContent('ready');
});

test('renders ErrorMessage when the realtime query fails', () => {
  queryState.data = undefined;
  queryState.error = new Error('network error');

  render(<RealtimePage websiteId="site-1" />);

  expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
});
