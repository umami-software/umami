import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { PageviewsChart } from './PageviewsChart';

const mocks = vi.hoisted(() => ({
  barChartProps: null as any,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: (props: any) => {
    mocks.barChartProps = props;
    return null;
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({ timezone: 'UTC', fromUtc: (d: Date) => d, toUtc: (d: Date) => d }),
}));

beforeEach(() => {
  mocks.barChartProps = null;
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 3, 12, 0, 0));
});

afterEach(() => {
  vi.useRealTimers();
});

test('renders bar datasets by default', () => {
  render(
    <PageviewsChart
      data={{
        sessions: [{ x: '2026-01-01 00:00:00', y: 5 }],
        pageviews: [{ x: '2026-01-01 00:00:00', y: 10 }],
      }}
      unit="day"
      minDate={new Date(2026, 0, 1)}
      maxDate={new Date(2026, 0, 3)}
    />,
  );

  const [visitors, views] = mocks.barChartProps.chartData.datasets;

  // The chart's bars/lines style is BarChart's, so the datasets leave their type to it.
  expect(mocks.barChartProps.chartType).toBe('bar');
  expect(visitors.type).toBeUndefined();
  expect(views.type).toBeUndefined();
  expect(visitors.data.map((p: any) => p.y)).toEqual([5, null, null]);
  expect(views.data.map((p: any) => p.y)).toEqual([10, null, null]);
});

test('renders line datasets and zero-fills empty buckets up to the current time', () => {
  render(
    <PageviewsChart
      chartType="line"
      data={{
        sessions: [{ x: '2026-01-01 00:00:00', y: 5 }],
        pageviews: [{ x: '2026-01-01 00:00:00', y: 10 }],
      }}
      unit="day"
      minDate={new Date(2026, 0, 1)}
      maxDate={new Date(2026, 0, 4)}
    />,
  );

  const [visitors, views] = mocks.barChartProps.chartData.datasets;

  expect(mocks.barChartProps.chartType).toBe('line');
  expect(visitors.type).toBeUndefined();
  expect(views.type).toBeUndefined();
  // Jan 1 has data, Jan 2-3 are empty past/current buckets (0), Jan 4 is in the future (null).
  expect(visitors.data.map((p: any) => p.y)).toEqual([5, 0, 0, null]);
  expect(views.data.map((p: any) => p.y)).toEqual([10, 0, 0, null]);
});
