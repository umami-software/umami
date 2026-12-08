import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, userEvent, waitFor } from '@/test/render';
import { BoardUTM } from './BoardUTM';
import { UTMPage } from './UTMPage';

const queryState = vi.hoisted(() => ({
  byType: {} as Record<string, { utm: string; views: number }[]>,
  error: null as Error | null,
  calls: [] as string[],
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
  useUTMMetricsQuery: ({ type }: { type: string }) => {
    queryState.calls.push(type);
    return {
      data: queryState.error ? undefined : (queryState.byType[type] ?? []),
      error: queryState.error,
      isLoading: false,
      isFetching: false,
    };
  },
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div data-test="controls" />,
}));

vi.mock('@/components/charts/PieChart', () => ({
  PieChart: ({
    chartData,
  }: {
    chartData: { labels: string[]; datasets: { data: number[] }[] };
  }) => (
    <div data-test="pie-chart">
      {chartData.labels.map((label, i) => `${label}:${chartData.datasets[0].data[i]}`).join(', ')}
    </div>
  ),
}));

beforeEach(() => {
  queryState.byType = {};
  queryState.error = null;
  queryState.calls = [];
});

test('loads utm_source by default and switches dimensions via the segmented control', async () => {
  queryState.byType = {
    utm_source: [
      { utm: 'google', views: 120 },
      { utm: 'newsletter', views: 30 },
    ],
    utm_medium: [{ utm: 'cpc', views: 80 }],
    utm_campaign: [{ utm: 'spring-launch', views: 50 }],
  };
  const user = userEvent.setup();

  render(<UTMPage websiteId="site-1" />);

  expect(screen.getByTestId('controls')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'google' })).toHaveAttribute(
    'href',
    expect.stringContaining('utmSource=eq.google'),
  );
  expect(screen.getByText('80%')).toBeInTheDocument();
  expect(screen.getByTestId('pie-chart')).toHaveTextContent('google:120, newsletter:30');
  expect(queryState.calls).toContain('utm_source');
  expect(queryState.calls).not.toContain('utm_medium');

  await user.click(screen.getByRole('button', { name: 'Medium' }));
  expect(await screen.findByRole('link', { name: 'cpc' })).toHaveAttribute(
    'href',
    expect.stringContaining('utmMedium=eq.cpc'),
  );

  await user.click(screen.getByRole('button', { name: 'Campaign' }));
  expect(await screen.findByRole('link', { name: 'spring-launch' })).toHaveAttribute(
    'href',
    expect.stringContaining('utmCampaign=eq.spring-launch'),
  );
});

test('searches, sorts, and pages UTM rows', async () => {
  queryState.byType = {
    utm_source: Array.from({ length: 25 }, (_, i) => ({
      utm: `source-${String(i + 1).padStart(2, '0')}`,
      views: 100 - i,
    })),
  };
  const user = userEvent.setup();

  render(<UTMPage websiteId="site-1" />);

  expect(screen.getByText('source-20')).toBeInTheDocument();
  expect(screen.queryByText('source-21')).not.toBeInTheDocument();

  // Sort alphabetically ascending by Source column
  const sortButtons = screen.getAllByRole('button', { name: 'Source' });
  const headerSort = sortButtons.find(btn => btn.getAttribute('aria-pressed') !== null);
  await user.click(headerSort ?? sortButtons[sortButtons.length - 1]);

  await user.type(screen.getByPlaceholderText('Search'), 'source-25');
  await waitFor(() => expect(screen.getByText('source-25')).toBeInTheDocument());
  expect(screen.queryByText('source-01')).not.toBeInTheDocument();
});

test('caps pie chart slices at top 10 plus Other', () => {
  queryState.byType = {
    utm_source: Array.from({ length: 12 }, (_, i) => ({
      utm: `src-${i + 1}`,
      views: 10,
    })),
  };

  render(<UTMPage websiteId="site-1" />);

  expect(screen.getByTestId('pie-chart')).toHaveTextContent('Other:20');
  expect(screen.getByTestId('pie-chart')).not.toHaveTextContent('src-11');
});

test('keeps table headers and renders empty state when there are no UTM rows', () => {
  queryState.byType = { utm_source: [] };

  render(<UTMPage websiteId="site-1" />);

  expect(screen.getByRole('button', { name: 'Views' })).toBeInTheDocument();
  expect(screen.getAllByText('No data available.').length).toBeGreaterThan(0);
  expect(screen.queryByText('NaN%')).not.toBeInTheDocument();
});

test('renders an error message when the UTM query fails', () => {
  queryState.error = new Error('boom');

  render(<UTMPage websiteId="site-1" />);

  expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
});

test('BoardUTM renders localized heading, formatted counts, and preserves heading when empty', () => {
  queryState.byType = { utm_campaign: [] };

  const { rerender } = render(<BoardUTM websiteId="site-1" param="utm_campaign" />);

  expect(screen.getByRole('heading', { name: 'Campaign' })).toBeInTheDocument();
  expect(screen.getAllByText('No data available.').length).toBeGreaterThan(0);

  queryState.byType = {
    utm_campaign: [{ utm: 'holiday', views: 1500 }],
  };
  rerender(<BoardUTM websiteId="site-1" param="utm_campaign" />);

  expect(screen.getByText('holiday')).toBeInTheDocument();
  expect(screen.getByText('1.50k')).toBeInTheDocument();
});
