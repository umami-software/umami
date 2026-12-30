import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BarChart } from './BarChart';

// The legend is all these tests need, so skip drawing the chart itself.
vi.mock('@umami/react-zen', async importOriginal => ({
  ...(await importOriginal<typeof import('@umami/react-zen')>()),
  ChartContainer: () => null,
}));

const chartData = {
  datasets: [
    { label: 'A', data: [1], backgroundColor: '#f00' },
    { label: 'B', data: [2], backgroundColor: '#0f0' },
    { label: 'C', data: [3], backgroundColor: '#00f' },
  ],
};

function renderChart(hiddenLabels = new Set<string>()) {
  const onLegendClick = vi.fn();

  render(
    <BarChart chartData={chartData} hiddenLabels={hiddenLabels} onLegendClick={onLegendClick} />,
  );

  return onLegendClick;
}

test('a click toggles only that item', () => {
  const onLegendClick = renderChart();

  fireEvent.click(screen.getByText('B'));

  expect(onLegendClick.mock.calls).toEqual([['B', true]]);
});

test.each([
  ['Ctrl', { ctrlKey: true }],
  ['⌘', { metaKey: true }],
  ['Alt', { altKey: true }],
])('a %s-click shows only that item', (_, modifier) => {
  const onLegendClick = renderChart();

  fireEvent.click(screen.getByText('B'), modifier);

  expect(onLegendClick.mock.calls).toEqual([
    ['A', true],
    ['C', true],
  ]);
});

test('a Ctrl-click shows a hidden item alone', () => {
  // B was hidden and C was showing; only B should show afterwards.
  const onLegendClick = renderChart(new Set(['A', 'B']));

  fireEvent.click(screen.getByText('B'), { ctrlKey: true });

  expect(onLegendClick.mock.calls).toEqual([
    ['B', false],
    ['C', true],
  ]);
});

test('a Ctrl-click on the only shown item shows everything again', () => {
  const onLegendClick = renderChart(new Set(['A', 'C']));

  fireEvent.click(screen.getByText('B'), { ctrlKey: true });

  expect(onLegendClick.mock.calls).toEqual([
    ['A', false],
    ['C', false],
  ]);
});

test('without a parent handler, a Ctrl-click hides the other items itself', () => {
  render(<BarChart chartData={chartData} />);

  fireEvent.click(screen.getByText('B'), { ctrlKey: true });

  // Hidden items are drawn muted in the legend.
  expect(screen.getByText('A').style.getPropertyValue('--zen-base-color')).toBe(
    'var(--text-muted)',
  );
  expect(screen.getByText('B').style.getPropertyValue('--zen-base-color')).not.toBe(
    'var(--text-muted)',
  );
  expect(screen.getByText('C').style.getPropertyValue('--zen-base-color')).toBe(
    'var(--text-muted)',
  );
});
