import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ThemeModeSelector } from './ThemeModeSelector';

test('renders system, light, and dark segmented options with the active option pressed', () => {
  render(<ThemeModeSelector value="system" onChange={vi.fn()} />);

  expect(screen.getByRole('radio', { name: 'System' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radiogroup')).toHaveAttribute('data-size', 'sm');
  expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'false');
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'false');
});

test('calls onChange when another theme mode is selected', async () => {
  const onChange = vi.fn();
  const { user } = render(<ThemeModeSelector value="system" onChange={onChange} />);

  await user.click(screen.getByRole('radio', { name: 'Dark' }));

  expect(onChange).toHaveBeenCalledWith('dark');
});

test('omits system option when includeSystem is false', () => {
  render(<ThemeModeSelector value="light" includeSystem={false} onChange={vi.fn()} />);

  expect(screen.queryByRole('radio', { name: 'System' })).not.toBeInTheDocument();
  expect(screen.getByRole('radio', { name: 'Light' })).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'false');
});
