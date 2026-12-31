import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ChartTypeToggle } from './ChartTypeToggle';

test('renders bar and line toggle buttons with the active option pressed', () => {
  render(<ChartTypeToggle value="bar" onChange={vi.fn()} />);

  const barButton = screen.getByRole('radio', { name: 'Bar' });
  const lineButton = screen.getByRole('radio', { name: 'Line' });

  expect(barButton).toHaveAttribute('aria-checked', 'true');
  expect(lineButton).toHaveAttribute('aria-checked', 'false');
});

test('switches to the other chart type when clicked', async () => {
  const onChange = vi.fn();
  const { user } = render(<ChartTypeToggle value="bar" onChange={onChange} />);

  await user.click(screen.getByRole('radio', { name: 'Line' }));

  expect(onChange).toHaveBeenCalledWith('line');
});

test('keeps the current chart type selected when clicking the active button', async () => {
  const onChange = vi.fn();
  const { user } = render(<ChartTypeToggle value="bar" onChange={onChange} />);

  await user.click(screen.getByRole('radio', { name: 'Bar' }));

  expect(onChange).not.toHaveBeenCalled();
});

test('shows the highlight behind the selected chart type', () => {
  const { container } = render(<ChartTypeToggle value="bar" onChange={vi.fn()} />);

  expect(container.querySelectorAll('[data-slot="segmented-control-item"]')).toHaveLength(2);
  // Without layout measurements Zen highlights the checked item directly.
  expect(
    container.querySelector('[data-slot="segmented-control-item"][data-checked]'),
  ).toHaveAccessibleName('Bar');
});
