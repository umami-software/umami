import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, userEvent } from '@/test/render';
import { BoardRevenueMetricsBar } from './BoardRevenueMetricsBar';
import { RevenueMetricsBar } from './RevenueMetricsBar';
import { RevenuePage } from './RevenuePage';

const mocks = vi.hoisted(() => ({
  stats: {
    data: undefined as any,
    isLoading: false,
    isFetching: false,
    error: null as Error | null,
  },
  chart: {
    data: undefined as any,
    isLoading: false,
    isFetching: false,
    error: null as Error | null,
  },
  metrics: {} as Record<string, { name: string; value: number; country?: string }[]>,
  sessions: {
    data: { data: [], count: 0, page: 1, pageSize: 20 },
    isLoading: false,
    isFetching: false,
    error: null as Error | null,
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({ timezone: 'UTC' }),
  useDateRange: () => ({
    dateRange: {
      startDate: new Date('2026-01-01T00:00:00'),
      endDate: new Date('2026-01-07T23:59:59'),
      unit: 'day',
    },
    compare: 'prev',
    hasComparison: true,
    isAllTime: false,
  }),
  useRevenueStatsQuery: () => mocks.stats,
  useRevenueChartQuery: () => mocks.chart,
  useRevenueMetricsQuery: (_websiteId: string, { type }: { type: string }) => ({
    data: mocks.metrics[type] ?? [],
    isLoading: false,
    isFetching: false,
    error: null,
  }),
  useRevenueSessionsQuery: () => mocks.sessions,
}));

vi.mock('@/components/hooks/queries/useRevenueStatsQuery', () => ({
  useRevenueStatsQuery: () => mocks.stats,
}));

vi.mock('@/components/hooks/queries/useRevenueMetricsQuery', () => ({
  useRevenueMetricsQuery: (_websiteId: string, { type }: { type: string }) => ({
    data: mocks.metrics[type] ?? [],
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="controls" />,
}));

vi.mock('@/components/input/CurrencySelect', () => ({
  CurrencySelect: ({ value }: { value: string }) => <div data-test="currency">{value}</div>,
}));

vi.mock('../../sessions/SessionModal', () => ({
  SessionModal: () => null,
}));

vi.mock('./RevenueChart', () => ({
  RevenueChart: ({
    metric,
    mode,
    chartType,
    loading,
  }: {
    metric?: string;
    mode?: string;
    chartType?: string;
    loading?: boolean;
  }) => (
    <div data-test="revenue-chart" data-metric={metric}>
      {mode} {chartType} {loading ? 'loading' : 'ready'}
    </div>
  ),
}));

vi.mock('./RevenueStatsChart', () => ({
  RevenueStatsChart: ({ metric }: { metric: string }) => (
    <div data-test="revenue-stats-chart">{metric}</div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.stats = {
    data: {
      sum: 1200,
      count: 10,
      average: 120,
      unique_count: 8,
      arpu: 15,
      comparison: { sum: 1000, count: 8, average: 100, unique_count: 8, arpu: 12 },
    },
    isLoading: false,
    isFetching: false,
    error: null,
  };
  mocks.chart = {
    data: { chart: [{ x: 'checkout', t: '2026-01-01', y: 1200, count: 10 }] },
    isLoading: false,
    isFetching: false,
    error: null,
  };
  mocks.metrics = {
    referrer: [{ name: 'google.com', value: 900 }],
    channel: [{ name: 'organicSearch', value: 600 }],
    country: [{ name: 'US', value: 850 }],
    region: [{ name: 'US-CA', country: 'US', value: 600 }],
  };
  mocks.sessions = {
    data: { data: [], count: 0, page: 1, pageSize: 20 },
    isLoading: false,
    isFetching: false,
    error: null,
  };
});

test('renders all 5 revenue metric cards, chart controls, breakdown tabs, and customers heading', async () => {
  const user = userEvent.setup();

  render(<RevenuePage websiteId="site-1" />);

  expect(screen.getByTestId('controls')).toBeInTheDocument();
  expect(screen.getByText('Total')).toBeInTheDocument();
  expect(screen.getByText('AOV')).toBeInTheDocument();
  expect(screen.getByText('ARPU')).toBeInTheDocument();
  expect(screen.getByText('Orders')).toBeInTheDocument();
  expect(screen.getByText('Unique Customers')).toBeInTheDocument();
  expect(screen.getByText('$1.20k')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Customers' })).toBeInTheDocument();

  // Switch chart type in period mode
  expect(screen.getByTestId('revenue-chart')).toHaveTextContent('period bar ready');
  await user.click(screen.getByRole('button', { name: 'Line' }));
  expect(screen.getByTestId('revenue-chart')).toHaveTextContent('period line ready');

  // Switch chart mode via SegmentedControl
  await user.click(screen.getByRole('button', { name: 'Cumulative' }));
  expect(getTestRouter().push).toHaveBeenCalledWith(
    expect.stringContaining('revenueChart=cumulative'),
  );

  // Switch Sources tab from Referrers to Channels
  expect(screen.getByText('google.com')).toBeInTheDocument();
  expect(screen.getByText('$900.00')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Channels' }));
  expect(await screen.findByText('$600.00')).toBeInTheDocument();
});

test.each([null, '0.0000'])(
  'shows no change on any card when total revenue is %s in both periods',
  sum => {
    const data = { sum, count: 0, average: 0, unique_count: 0, arpu: 0 };

    render(<RevenueMetricsBar data={{ ...data, comparison: data } as any} currency="USD" />);

    expect(screen.getAllByText('0%')).toHaveLength(5);
    expect(screen.queryByText('100%')).not.toBeInTheDocument();
  },
);

test('hides ChartTypeToggle when cumulative mode is active', () => {
  render(<RevenuePage websiteId="site-1" />, { route: '/?revenueChart=cumulative' });

  expect(screen.getByTestId('revenue-chart')).toHaveTextContent('cumulative');
  expect(screen.queryByRole('button', { name: 'Line' })).not.toBeInTheDocument();
});

test('shows inline loading skeletons on the 5 metric cards without blocking downstream sections', () => {
  mocks.stats = { data: undefined, isLoading: true, isFetching: true, error: null };

  render(<RevenuePage websiteId="site-1" />);

  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(5);
  expect(screen.getByText('google.com')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Customers' })).toBeInTheDocument();
});

test('BoardRevenueMetricsBar renders all 5 metric cards with inline loading skeletons', () => {
  mocks.stats = { data: undefined, isLoading: true, isFetching: true, error: null };

  render(<BoardRevenueMetricsBar websiteId="site-1" currency="USD" />);

  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(5);
  expect(screen.getByText('Unique Customers')).toBeInTheDocument();
});

test('charts orders by event, with the cumulative mode, when its card is selected', async () => {
  const user = userEvent.setup();

  render(<RevenuePage websiteId="site-1" />, { route: '/?revenueChart=cumulative' });

  expect(screen.getByRole('button', { name: /^Total/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByTestId('revenue-chart')).toHaveAttribute('data-metric', 'sum');

  await user.click(screen.getByRole('button', { name: /^Orders/ }));

  expect(screen.getByRole('button', { name: /^Orders/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /^Total/ })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByTestId('revenue-chart')).toHaveAttribute('data-metric', 'count');
  expect(screen.getByTestId('revenue-chart')).toHaveTextContent('cumulative');
});

test.each([
  [/^AOV/, 'average'],
  [/^ARPU/, 'arpu'],
  [/^Unique Customers/, 'unique_count'],
])('charts %s on its own, without the cumulative mode', async (name, metric) => {
  const user = userEvent.setup();

  render(<RevenuePage websiteId="site-1" />, { route: '/?revenueChart=cumulative' });
  await user.click(screen.getByRole('button', { name }));

  expect(screen.getByTestId('revenue-stats-chart')).toHaveTextContent(metric);
  expect(screen.queryByTestId('revenue-chart')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Cumulative' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Line' })).toBeInTheDocument();
});

test('BoardRevenueMetricsBar cards are not selectable', () => {
  render(<BoardRevenueMetricsBar websiteId="site-1" currency="USD" />);

  expect(screen.getByText('Orders')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /^Orders/ })).not.toBeInTheDocument();
});
