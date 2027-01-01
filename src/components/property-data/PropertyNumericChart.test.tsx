import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { PropertyNumericChart } from './PropertyNumericChart';

const mocks = vi.hoisted(() => ({
  barChartProps: null as any,
  stats: {} as Record<string, number>,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: (props: any) => {
    mocks.barChartProps = props;
    return null;
  },
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  usePropertyNumericSeriesQuery: () => ({ data: [] }),
  usePropertyNumericStatsQuery: () => ({ data: mocks.stats }),
}));

function renderStats(stats: Record<string, number>) {
  mocks.stats = stats;
  render(
    <PropertyNumericChart
      source="event"
      websiteId="website-id"
      eventName="own-buy"
      propertyName="price"
    />,
  );
}

beforeEach(() => {
  mocks.barChartProps = null;
});

test('keeps the decimals of the property stats', () => {
  renderStats({ total: 64.98, average: 21.66, median: 19.99, max: 25, min: 0.0025 });

  for (const value of ['64.98', '21.66', '19.99', '25', '0.0025']) {
    expect(screen.getByText(value)).toBeInTheDocument();
  }
});

test('limits repeating decimals and still shortens large values', () => {
  renderStats({
    total: 103735.05,
    average: 3.3333333333,
    median: 1234.56,
    max: 999.99,
    min: -12.5,
  });

  for (const value of ['104k', '3.3333', '1.23k', '999.99', '-12.5']) {
    expect(screen.getByText(value)).toBeInTheDocument();
  }
});

test('keeps decimals in the chart tooltip', () => {
  renderStats({ total: 1.2, average: 0.4, median: 0.4, max: 0.4, min: 0.4 });

  expect(mocks.barChartProps.formatValue(0.4)).toBe('0.4');
});
