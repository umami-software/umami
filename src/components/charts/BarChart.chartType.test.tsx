import { Children, isValidElement, type ReactNode } from 'react';
import { Area, Bar, Line } from 'recharts';
import { beforeEach, expect, test, vi } from 'vitest';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { removeUserConfig } from '@/store/user-config';
import { render, screen } from '@/test/render';
import { BarChart } from './BarChart';

const chartProps = vi.hoisted(() => ({ current: null as any }));

// Render the chart's children directly and capture the recharts chart's props.
vi.mock('@umami/react-zen', async importOriginal => ({
  ...(await importOriginal<typeof import('@umami/react-zen')>()),
  ChartContainer: ({ children }: any) => children,
}));

vi.mock('recharts', async importOriginal => ({
  ...(await importOriginal<typeof import('recharts')>()),
  ComposedChart: (props: any) => {
    chartProps.current = props;
    return null;
  },
}));

beforeEach(() => {
  chartProps.current = null;
  removeUserConfig(CHART_TYPE_CONFIG);
});

/** The series the chart draws, as the recharts component each one became. */
function seriesTypes() {
  const types: string[] = [];
  const visit = (node: ReactNode) =>
    Children.forEach(node, child => {
      if (!isValidElement(child)) return;
      if (child.type === Bar) types.push('bar');
      else if (child.type === Area) types.push('area');
      else if (child.type === Line) types.push('line');
      else visit((child.props as { children?: ReactNode }).children);
    });

  visit(chartProps.current.children);

  return types;
}

const chartData = {
  datasets: [
    { label: 'Visitors', data: [{ x: '2026-01-01', y: 3 }] },
    // A previous-period line names its type, so the toggle must leave it a line.
    { label: 'Previous', type: 'line' as const, data: [{ x: '2026-01-01', y: 2 }] },
  ],
};

const renderChart = (chartType?: 'bar' | 'line', showChartToggle?: boolean) =>
  render(
    <BarChart
      unit="day"
      minDate={new Date(2026, 0, 1)}
      maxDate={new Date(2026, 0, 1)}
      chartData={chartData}
      chartType={chartType}
      showChartToggle={showChartToggle}
    />,
  );

test('draws untyped datasets as bars when the toggle is on bars', () => {
  renderChart('bar');

  expect(seriesTypes()).toEqual(['bar', 'line']);
  expect(screen.queryByRole('button', { name: 'Line' })).not.toBeInTheDocument();
});

// The shared line style fills under the line, which recharts draws as an area.
test('draws untyped datasets as filled lines when the toggle is on lines', () => {
  renderChart('line');

  expect(seriesTypes()).toEqual(['area', 'line']);
  expect(screen.queryByRole('button', { name: 'Bar' })).not.toBeInTheDocument();
});

test('shows the bar/line toggle by default when uncontrolled and switches chart type', async () => {
  const { user } = renderChart();

  expect(seriesTypes()).toEqual(['bar', 'line']);
  expect(screen.getByRole('button', { name: 'Bar' })).toHaveAttribute('aria-pressed', 'true');

  await user.click(screen.getByRole('button', { name: 'Line' }));

  expect(seriesTypes()).toEqual(['area', 'line']);
  expect(screen.getByRole('button', { name: 'Line' })).toHaveAttribute('aria-pressed', 'true');
});

test('hides the built-in toggle when showChartToggle is false', () => {
  renderChart(undefined, false);

  expect(seriesTypes()).toEqual(['bar', 'line']);
  expect(screen.queryByRole('button', { name: 'Line' })).not.toBeInTheDocument();
});
