import { expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { WebsiteDateFilter } from './WebsiteDateFilter';

test('shows the preset name after stepping back to the current period', () => {
  render(<WebsiteDateFilter />, { route: '/?date=7day&offset=0' });

  expect(screen.getByRole('combobox', { name: 'Select date' })).toHaveTextContent('Last 7 days');
});

test('shows the dates of an earlier period', () => {
  render(<WebsiteDateFilter />, { route: '/?date=7day&offset=-1' });

  expect(screen.getByRole('combobox', { name: 'Select date' })).toHaveTextContent('—');
});
