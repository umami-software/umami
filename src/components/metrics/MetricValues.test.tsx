import { expect, test, vi } from 'vitest';
import { render, screen, userEvent } from '@/test/render';
import { ListTable } from './ListTable';
import { MetricCard } from './MetricCard';

test('a metric card shows its value and change, and updates them', () => {
  const { rerender } = render(
    <MetricCard value={120} change={20} showChange formatValue={n => `${n} visits`} />,
  );
  expect(screen.getByText('120 visits')).toBeInTheDocument();
  expect(screen.getByText('20%')).toBeInTheDocument();
  rerender(<MetricCard value={180} change={60} showChange formatValue={n => `${n} visits`} />);
  expect(screen.getByText('180 visits')).toBeInTheDocument();
  expect(screen.getByText('50%')).toBeInTheDocument();
});

test('a list table shows its counts and percentages, and updates them', () => {
  const { rerender } = render(
    <ListTable
      data={[{ label: 'Home', count: 42, percent: 75 }]}
      formatCount={n => `${n} views`}
    />,
  );
  expect(screen.getByText('42 views')).toBeInTheDocument();
  expect(screen.getByText('75%')).toBeInTheDocument();
  rerender(
    <ListTable
      data={[{ label: 'Home', count: 84, percent: 50 }]}
      formatCount={n => `${n} views`}
    />,
  );
  expect(screen.getByText('84 views')).toBeInTheDocument();
  expect(screen.getByText('50%')).toBeInTheDocument();
});

test('a clickable metric card is a toggle button that responds to the keyboard', async () => {
  const user = userEvent.setup();
  const onClick = vi.fn();
  render(<MetricCard value={1} label="LCP" onClick={onClick} selected />);
  const card = screen.getByRole('button', { pressed: true });
  await user.click(card);
  await user.keyboard('{Enter}');
  await user.keyboard(' ');
  expect(onClick).toHaveBeenCalledTimes(3);
});

test('a plain metric card is not interactive', () => {
  render(<MetricCard value={1} label="Visitors" />);
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
});
