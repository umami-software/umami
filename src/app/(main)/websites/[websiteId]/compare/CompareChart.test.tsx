import { beforeEach, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { CompareChart } from './CompareChart';

const mocks = vi.hoisted(() => ({
  barChartProps: null as any,
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({ timezone: 'UTC', fromUtc: (d: Date) => d }),
  useDateRange: () => ({
    dateRange: {
      startDate: new Date(2026, 0, 1),
      endDate: new Date(2026, 0, 2),
      unit: 'hour',
      value: '24hour',
    },
    dateCompare: { compare: 'prev' },
  }),
  useWebsiteStatsSeriesQuery: () => ({
    data: { series: [], compare: { series: [], startDate: '2025-12-31T00:00:00.000Z' } },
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

beforeEach(() => {
  mocks.barChartProps = null;
});

test('passes chartType to BarChart so it does not render a second chart toggle', () => {
  const { rerender } = render(
    <CompareChart websiteId="website-1" metric="visitors" chartType="bar" />,
  );
  expect(mocks.barChartProps.chartType).toBe('bar');

  rerender(<CompareChart websiteId="website-1" metric="visitors" chartType="line" />);
  expect(mocks.barChartProps.chartType).toBe('line');
});
