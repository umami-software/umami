import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ThemeModeSelector } from './ThemeModeSelector';

test('renders system, light, and dark segmented options with the active option pressed', () => {
  render(<ThemeModeSelector value="system" onChange={vi.fn()} />);

  expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('data-size', 'sm');
  expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'false');
  expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'false');
});

test('calls onChange when another theme mode is selected', async () => {
  const onChange = vi.fn();
  const { user } = render(<ThemeModeSelector value="system" onChange={onChange} />);

  await user.click(screen.getByRole('button', { name: 'Dark' }));

  expect(onChange).toHaveBeenCalledWith('dark');
});

test('omits system option when includeSystem is false', () => {
  render(<ThemeModeSelector value="light" includeSystem={false} onChange={vi.fn()} />);

  expect(screen.queryByRole('button', { name: 'System' })).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Light' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'false');
});
