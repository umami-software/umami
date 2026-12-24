import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getMonthDateRangeValue } from '@/lib/date';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { MonthFilter } from './MonthFilter';

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 15), toFake: ['Date'] });
});

afterEach(() => {
  vi.useRealTimers();
});

const pushedDate = () =>
  new URL(getTestRouter().push.mock.lastCall?.[0], 'http://localhost').searchParams.get('date');

// Changing only the month of Jan 31 gives Feb 31, which JavaScript moves into March.
test.each([
  ['a shorter month', new Date(2026, 0, 31), 0, 'February', new Date(2026, 1, 1)],
  ['a year without Feb 29', new Date(2024, 1, 29), 1, '2025', new Date(2025, 1, 1)],
])('selects %s when the current range starts at the end of a month', async (...args) => {
  const [, startDate, select, option, expected] = args;
  const date = `range:${startDate.getTime()}:${startDate.getTime() + 1000}`;
  const { user } = render(<MonthFilter />, { route: `/websites/1/retention?date=${date}` });

  await user.click(screen.getAllByRole('combobox')[select]);
  await user.click(await screen.findByRole('option', { name: option }));

  expect(pushedDate()).toBe(getMonthDateRangeValue(expected));
});
