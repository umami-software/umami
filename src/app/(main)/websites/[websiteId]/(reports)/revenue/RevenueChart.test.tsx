import { render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { RevenueChart } from './RevenueChart';

const { barChart } = vi.hoisted(() => ({ barChart: vi.fn(() => null) }));

vi.mock('@/components/charts/BarChart', () => ({ BarChart: barChart }));
vi.mock('@/components/hooks', () => ({
  useBarDrillDown: () => undefined,
  useChartType: () => ['bar', () => {}],
  useLocale: () => ({ locale: 'en-US', dateLocale: 'en-US' }),
  useMessages: () => ({ t: (label: string) => label, labels: { revenue: 'Revenue' } }),
  useThemeColors: () => ({ colors: { theme: { primary: '#2680eb' } } }),
  useTimezone: () => ({ timezone: 'Asia/Tokyo' }),
}));

afterEach(() => {
  vi.useRealTimers();
});

test('includes today’s revenue and leaves tomorrow empty in the report timezone', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-29T23:30:00Z'));

  render(
    <RevenueChart
      data={[
        { x: 'purchase', t: '2026-11-29T00:00:00Z', y: 10, count: 1 },
        { x: 'purchase', t: '2026-11-30T00:00:00Z', y: 42, count: 1 },
      ]}
      mode="cumulative"
      unit="day"
      minDate={new Date(2026, 10, 28)}
      maxDate={new Date(2026, 11, 1, 23, 59, 59)}
      currency="USD"
    />,
  );

  expect(barChart).toHaveBeenCalledWith(
    expect.objectContaining({
      chartData: expect.objectContaining({
        datasets: [
          expect.objectContaining({
            data: [
              expect.objectContaining({ x: '2026-11-28', y: 0 }),
              expect.objectContaining({ x: '2026-11-29', y: 10 }),
              expect.objectContaining({ x: '2026-11-30', y: 52 }),
              expect.objectContaining({ x: '2026-12-01', y: null }),
            ],
          }),
        ],
      }),
    }),
    undefined,
  );
});
