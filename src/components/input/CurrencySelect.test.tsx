import { expect, test, vi } from 'vitest';
import { render, screen, waitFor } from '@/test/render';
import { CurrencySelect } from './CurrencySelect';

test('filters currencies by the search text and selects one with the keyboard', async () => {
  const onChange = vi.fn();
  const { user } = render(<CurrencySelect value="USD" onChange={onChange} />);

  await user.click(screen.getByRole('combobox'));

  const search = await screen.findByRole('combobox', { name: 'Search' });
  await waitFor(() => expect(search).toHaveFocus());
  await user.keyboard('euro');

  expect(screen.getAllByRole('option').map(option => option.textContent)).toEqual(['EUR — Euro']);

  await user.keyboard('{ArrowDown}{Enter}');

  expect(onChange).toHaveBeenCalledWith('EUR');
});

test('shows a message when no currency matches', async () => {
  const { user } = render(<CurrencySelect value="USD" />);

  await user.click(screen.getByRole('combobox'));
  await user.type(await screen.findByRole('combobox', { name: 'Search' }), 'zzz');

  expect(screen.getByText('No results found.')).toBeInTheDocument();
  expect(screen.queryAllByRole('option')).toHaveLength(0);
});
