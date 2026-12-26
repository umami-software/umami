import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, userEvent } from '@/test/render';
import { PerformancePage } from './PerformancePage';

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
    isPlaceholderData: false,
    error: null as Error | null,
  },
  metricsByType: {} as Record<string, { name: string; p50: number; p75: number; p95: number }[]>,
}));

vi.mock('@/components/hooks/queries/usePerformanceStatsQuery', () => ({
  usePerformanceStatsQuery: () => mocks.stats,
}));

vi.mock('@/components/hooks/queries/usePerformanceChartQuery', () => ({
  usePerformanceChartQuery: () => mocks.chart,
}));

vi.mock('@/components/hooks/queries/usePerformanceMetricsQuery', () => ({
  usePerformanceMetricsQuery: ({ type }: { type: string }) => ({
    data: mocks.metricsByType[type] ?? [],
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
    error: null,
  }),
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
  }),
  usePerformanceStatsQuery: () => mocks.stats,
  usePerformanceChartQuery: () => mocks.chart,
  usePerformanceMetricsQuery: ({ type }: { type: string }) => ({
    data: mocks.metricsByType[type] ?? [],
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
    error: null,
  }),
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="controls" />,
}));

vi.mock('@/components/input/UnitFilter', () => ({
  UnitFilter: () => <div data-test="unit-filter" />,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: ({
    chartType,
    grouped,
    loading,
    formatValue,
  }: {
    chartType?: string;
    grouped?: boolean;
    loading?: boolean;
    formatValue?: (v: number) => string;
  }) => (
    <div data-test="perf-chart">
      {chartType} grouped:{String(!!grouped)} {loading ? 'loading' : 'ready'} sample:
      {formatValue?.(0.08)}
    </div>
  ),
}));

beforeEach(() => {
  mocks.stats = {
    data: {
      count: 1200,
      lcp: { p50: 1400, p75: 2100, p95: 4200, count: 1200 },
      inp: { p50: 90, p75: 150, p95: 320, count: 1200 },
      cls: { p50: 0.02, p75: 0.08, p95: 0.25, count: 1200 },
      fcp: { p50: 800, p75: 1200, p95: 2500, count: 1200 },
      ttfb: { p50: 200, p75: 400, p95: 900, count: 1200 },
    },
    isLoading: false,
    isFetching: false,
    error: null,
  };
  mocks.chart = {
    data: { chart: [{ t: '2026-01-01', p50: 1400, p75: 2100, p95: 4200 }] },
    isLoading: false,
    isFetching: false,
    isPlaceholderData: false,
    error: null,
  };
  mocks.metricsByType = {
    path: [{ name: '/pricing', p50: 900, p75: 1850, p95: 3400 }],
    title: [{ name: 'Pricing', p50: 900, p75: 1850, p95: 3400 }],
    device: [{ name: 'desktop', p50: 1000, p75: 1900, p95: 3200 }],
    browser: [{ name: 'chrome', p50: 950, p75: 1750, p95: 3000 }],
  };
});

test('switches percentiles via SegmentedControl, toggles chart type, and formats CLS tooltips', async () => {
  const user = userEvent.setup();

  render(<PerformancePage websiteId="site-1" />);

  expect(screen.getByTestId('controls')).toBeInTheDocument();
  expect(screen.getByText('2.10 s')).toBeInTheDocument(); // p75 LCP
  expect(screen.getByText(/1\.20k/)).toBeInTheDocument(); // sample size

  // Switch percentile to p95
  await user.click(screen.getByRole('button', { name: 'p95' }));
  expect(screen.getByText('4.20 s')).toBeInTheDocument();

  // Click CLS card and verify formatValue formats 0.08 as 0.080
  await user.click(screen.getByRole('button', { name: /CLS/ }));
  expect(screen.getByTestId('perf-chart')).toHaveTextContent('sample:0.080');

  // Toggle chart type to line
  await user.click(screen.getByRole('button', { name: 'Line' }));
  expect(screen.getByTestId('perf-chart')).toHaveTextContent('line grouped:false ready');
});

test('renders clickable path filter links and switches Environment tabs', async () => {
  const user = userEvent.setup();

  render(<PerformancePage websiteId="site-1" />);

  expect(screen.getByRole('link', { name: '/pricing' })).toHaveAttribute(
    'href',
    expect.stringContaining('path=eq.%2Fpricing'),
  );
  expect(screen.getByText('1.85 s')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Browsers' }));
  expect(await screen.findByText('1.75 s')).toBeInTheDocument();
});

test('shows inline metric skeletons while stats load and hides Good badge on zero samples', () => {
  mocks.stats = { data: undefined, isLoading: true, isFetching: true, error: null };

  const { rerender } = render(<PerformancePage websiteId="site-1" />);
  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(5);

  mocks.stats = {
    data: {
      count: 0,
      lcp: { p50: 0, p75: 0, p95: 0, count: 0 },
      inp: { p50: 0, p75: 0, p95: 0, count: 0 },
      cls: { p50: 0, p75: 0, p95: 0, count: 0 },
      fcp: { p50: 0, p75: 0, p95: 0, count: 0 },
      ttfb: { p50: 0, p75: 0, p95: 0, count: 0 },
    },
    isLoading: false,
    isFetching: false,
    error: null,
  };

  rerender(<PerformancePage websiteId="site-1" />);
  expect(screen.queryByText('Good')).not.toBeInTheDocument();
});

test('treats a measured CLS of 0 as a good score, but not a metric without samples', () => {
  mocks.stats.data.cls = { p50: 0, p75: 0, p95: 0, count: 1200 };
  mocks.stats.data.inp = { p50: 0, p75: 0, p95: 0, count: 0 };
  mocks.metricsByType.path = [{ name: '/stable', p50: 0, p75: 0, p95: 0 }];

  render(<PerformancePage websiteId="site-1" />);

  expect(screen.getByRole('button', { name: /CLS/ })).toHaveTextContent('Good');
  expect(screen.getByRole('button', { name: /INP/ })).not.toHaveTextContent('Good');
  expect(screen.getByRole('link', { name: '/stable' })).toBeInTheDocument();
});
