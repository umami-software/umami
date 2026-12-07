import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ActionToggle } from './ActionToggle';

test('shows both actions with the current one pressed', () => {
  render(<ActionToggle value="event" />);

  expect(screen.getByRole('button', { name: 'Viewed page' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  expect(screen.getByRole('button', { name: 'Triggered event' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('reports the chosen action', async () => {
  const onValueChange = vi.fn();
  const { user } = render(<ActionToggle value="path" onValueChange={onValueChange} />);

  await user.click(screen.getByRole('button', { name: 'Triggered event' }));

  expect(onValueChange).toHaveBeenCalledWith('event');
});

test('keeps the current action when it is pressed again', async () => {
  const onValueChange = vi.fn();
  const { user } = render(<ActionToggle value="path" onValueChange={onValueChange} />);

  await user.click(screen.getByRole('button', { name: 'Viewed page' }));

  expect(onValueChange).not.toHaveBeenCalled();
});
