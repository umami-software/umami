import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ChartTypeToggle } from './ChartTypeToggle';

test('renders bar and line toggle buttons with the active option pressed', () => {
  render(<ChartTypeToggle value="bar" onChange={vi.fn()} />);

  const barButton = screen.getByRole('button', { name: 'Bar chart' });
  const lineButton = screen.getByRole('button', { name: 'Line chart' });

  expect(barButton).toHaveAttribute('aria-pressed', 'true');
  expect(lineButton).toHaveAttribute('aria-pressed', 'false');
});

test('switches to the other chart type when clicked', async () => {
  const onChange = vi.fn();
  const { user } = render(<ChartTypeToggle value="bar" onChange={onChange} />);

  await user.click(screen.getByRole('button', { name: 'Line chart' }));

  expect(onChange).toHaveBeenCalledWith('line');
});

test('keeps the current chart type selected when clicking the active button', async () => {
  const onChange = vi.fn();
  const { user } = render(<ChartTypeToggle value="bar" onChange={onChange} />);

  await user.click(screen.getByRole('button', { name: 'Bar chart' }));

  expect(onChange).not.toHaveBeenCalled();
});

test('shows the highlight behind the selected chart type', () => {
  // The group's highlight only finds items that keep their toggle-group-item slot, which a
  // tooltip trigger wrapped around them would replace.
  const { container } = render(<ChartTypeToggle value="bar" onChange={vi.fn()} />);

  expect(container.querySelectorAll('[data-slot="toggle-group-item"]')).toHaveLength(2);
  expect(container.querySelector('[data-slot="toggle-group-indicator"]')).toHaveAttribute(
    'data-active',
    'true',
  );
});
