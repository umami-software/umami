import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { EventsChart } from './EventsChart';

const mocks = vi.hoisted(() => ({
  barChartProps: null as any,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: vi.fn((props: any) => {
    mocks.barChartProps = props;
    return <div data-testid="bar-chart" />;
  }),
}));

vi.mock('@/components/hooks', async importOriginal => {
  const original = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...original,
    useTimezone: () => ({
      timezone: 'UTC',
      fromUtc: (date: Date) => date,
      toUtc: (date: Date) => date,
    }),
    useDateRange: () =>
      ({
        dateRange: {
          startDate: new Date(2026, 0, 1),
          endDate: new Date(2026, 0, 3),
          unit: 'day',
        },
      }) as any,
    useChartType: () => ['bar', () => {}] as const,
    useBarDrillDown: () => () => {},
    useWebsiteEventsSeriesQuery: () =>
      ({
        data: [
          { x: '__proto__', t: '2026-01-01 00:00:00', y: 1 },
          { x: 'constructor', t: '2026-01-01 00:00:00', y: 2 },
        ],
        isLoading: false,
        isFetching: false,
        error: null,
      }) as any,
  };
});

describe('EventsChart', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 3, 12));
    mocks.barChartProps = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('renders events named __proto__ and constructor', () => {
    expect(() => render(<EventsChart websiteId="website-id" />)).not.toThrow();

    expect(screen.getByTestId('bar-chart')).toBeInTheDocument();

    const labels = mocks.barChartProps.chartData.datasets.map((dataset: any) => dataset.label);

    expect(labels).toHaveLength(2);
    expect(labels).toEqual(expect.arrayContaining(['__proto__', 'constructor']));
  });
});
