import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { RevenueChart } from './RevenueChart';
import { RevenueStatsChart } from './RevenueStatsChart';

const mocks = vi.hoisted(() => ({ barChartProps: null as any, series: [] as any[] }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({ timezone: 'UTC', fromUtc: (d: Date) => d }),
  useRevenueStatsSeriesQuery: () => ({
    data: { series: mocks.series },
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: (props: any) => {
    mocks.barChartProps = props;
    return null;
  },
}));

// Revenue is a decimal string on Postgres. Day 1: 100 + 50 from two events. Day 2: 20. Day 3:
// a refund of 40. Day 4: nothing.
const rows: any[] = [
  { x: 'purchase', t: '2026-03-01T00:00:00Z', y: '100', count: 1 },
  { x: 'upsell', t: '2026-03-01T00:00:00Z', y: '50', count: 1 },
  { x: 'purchase', t: '2026-03-02T00:00:00Z', y: '20', count: 1 },
  { x: 'refund', t: '2026-03-03T00:00:00Z', y: '-40', count: 0 },
];
const range = { startDate: new Date(2026, 2, 1), endDate: new Date(2026, 2, 4, 23, 59, 59) };
const chartProps = { unit: 'day', minDate: range.startDate, maxDate: range.endDate };

const getSeries = () =>
  Object.fromEntries(
    mocks.barChartProps.chartData.datasets.map((dataset: any) => [
      dataset.label,
      dataset.data.map((point: any) => point.y),
    ]),
  );

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 5, 1));
  mocks.barChartProps = null;
  mocks.series = [
    { x: '2026-03-01T00:00:00Z', average: 75, arpu: 50, unique_count: 1 },
    { x: '2026-03-03T00:00:00Z', average: 0, arpu: -20, unique_count: 1 },
  ];
});

afterEach(() => {
  vi.useRealTimers();
});

test('RevenueChart adds up decimal strings in cumulative mode', () => {
  render(<RevenueChart {...chartProps} data={rows} mode="cumulative" currency="USD" />);

  expect(getSeries()).toEqual({ Revenue: [150, 170, 130, 130] });
  expect(mocks.barChartProps.currency).toBe('USD');
});

test('RevenueChart shows orders by event, without a currency', () => {
  render(
    <RevenueChart {...chartProps} data={rows} metric="count" chartType="bar" currency="USD" />,
  );

  expect(getSeries()).toEqual({
    purchase: [1, 1, null, null],
    upsell: [1, null, null, null],
    refund: [null, null, 0, null],
  });
  expect(mocks.barChartProps.currency).toBeUndefined();
});

test('RevenueChart adds up orders in cumulative mode', () => {
  render(
    <RevenueChart {...chartProps} data={rows} metric="count" mode="cumulative" currency="USD" />,
  );

  expect(getSeries()).toEqual({ Orders: [2, 3, 3, 3] });
});

test.each([
  ['average', 'AOV', [75, null, 0, null], 'USD'],
  ['arpu', 'ARPU', [50, null, -20, null], 'USD'],
  ['unique_count', 'Unique Customers', [1, null, 1, null], undefined],
] as const)('RevenueStatsChart draws %s as one series', (metric, label, values, currency) => {
  render(
    <RevenueStatsChart
      {...range}
      websiteId="site-1"
      metric={metric}
      chartType="bar"
      unit="day"
      currency="USD"
    />,
  );

  expect(getSeries()).toEqual({ [label]: values });
  expect(mocks.barChartProps.currency).toBe(currency);
});

test('RevenueStatsChart fills empty buckets with 0 up to today on a line chart', () => {
  vi.setSystemTime(new Date(2026, 2, 3, 12));

  render(
    <RevenueStatsChart
      {...range}
      websiteId="site-1"
      metric="average"
      chartType="line"
      unit="day"
      currency="USD"
    />,
  );

  expect(getSeries()).toEqual({ AOV: [75, 0, 0, null] });
});
