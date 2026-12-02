import { screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { CHART_TYPE_CONFIG, CONVERSION_CHART_TYPE_CONFIG } from '@/lib/constants';
import { removeItem, setItem } from '@/lib/storage';
import { getTestRouter } from '@/test/navigation';
import { render } from '@/test/render';
import { GoalModal } from './GoalExpandedView';

vi.mock('@/components/charts/Chart', () => ({ Chart: () => null }));

const chartQuery = vi.hoisted(() =>
  vi.fn((_params: { startDate?: Date; endDate?: Date }) => ({
    data: [],
    isLoading: false,
    error: null,
  })),
);

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useGoalDefinitionQuery: (_websiteId: string, id: string) => ({
      data:
        id === 'goal-1'
          ? {
              id: 'goal-1',
              name: 'Signups',
              type: 'goal',
              websiteId: 'website-1',
              parameters: { type: 'event', value: 'signup' },
            }
          : undefined,
      isLoading: false,
    }),
    useGoalQuery: () => ({ data: { num: 300, total: 1200 }, isLoading: false, error: null }),
    useGoalSummaryQuery: () => ({ data: { completions: 420, median: 71 } }),
    useGoalChartQuery: chartQuery,
    useGoalBreakdownQuery: () => ({
      data: [
        { name: 'desktop', visitors: 800, converted: 200 },
        { name: 'mobile', visitors: 1000, converted: 5 },
      ],
      isLoading: false,
      error: null,
    }),
  };
});

const renderGoal = (goal = 'goal-1') =>
  render(<GoalModal websiteId="website-1" />, {
    route: `/websites/website-1/goals?date=7day&goal=${goal}`,
  });

describe('GoalModal', () => {
  test('stays closed without a goal in the URL', () => {
    render(<GoalModal websiteId="website-1" />, { route: '/websites/website-1/goals' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // The cards must match the goals list: 300 of 1200 is 25%.
  test('opens the goal named in the URL and closes by removing it', async () => {
    const { user } = renderGoal();

    const dialog = await screen.findByRole('dialog', { name: 'Signups' });

    expect(within(dialog).getByText('signup')).toBeInTheDocument();
    expect(within(dialog).getAllByText('25%')).toHaveLength(1);
    expect(within(dialog).getByText('1.20k → 300')).toBeInTheDocument();
    // 420 completions by 300 converted visitors.
    expect(within(dialog).getByText('420')).toBeInTheDocument();
    expect(within(dialog).getByText('1.4 per visitor')).toBeInTheDocument();
    expect(within(dialog).getByText('1m 11s')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Closing keeps the rest of the URL, such as the date range.
    expect(getTestRouter().replace).toHaveBeenCalledWith('/websites/website-1/goals?date=7day', {
      scroll: false,
    });
  });

  // A link to a deleted goal must explain itself rather than show an empty dialog.
  test('shows a deleted goal as unavailable', async () => {
    renderGoal('goal-deleted');

    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Goal unavailable')).toBeInTheDocument();
  });

  test('opens on conversion over time', async () => {
    renderGoal();

    const dialog = await screen.findByRole('dialog', { name: 'Signups' });

    expect(within(dialog).getByRole('tab', { name: 'Conversion over time' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  // Small rates keep a decimal so they don't read as 0%.
  test('breaks conversion down by session attribute', async () => {
    const { user } = renderGoal();

    const dialog = await screen.findByRole('dialog', { name: 'Signups' });

    await user.click(within(dialog).getByRole('tab', { name: 'Breakdown' }));

    expect(
      within(within(dialog).getByRole('tabpanel', { name: 'Breakdown' }))
        .getAllByText(/^[\d.]+%$/)
        .map(el => el.textContent),
    ).toEqual(['25%', '0.5%']);
  });

  // A trend needs its own window: changing it must not change the page behind the modal.
  test('gives conversion over time its own date range, starting from the page', async () => {
    const { user } = renderGoal();

    const dialog = await screen.findByRole('dialog', { name: 'Signups' });
    const dateFilter = () =>
      within(within(dialog).getByRole('tabpanel', { name: 'Conversion over time' })).getByRole(
        'combobox',
      );

    expect(dateFilter()).toHaveTextContent('Last 7 days');

    await user.click(dateFilter());
    await user.click(await screen.findByRole('option', { name: 'Last 90 days' }));

    expect(dateFilter()).toHaveTextContent('Last 90 days');

    // Whole days at either end, so a range can round to one day more than its name.
    const days = ({ startDate, endDate }: { startDate?: Date; endDate?: Date }) =>
      (+endDate - +startDate) / 86_400_000;

    expect(days(chartQuery.mock.calls[0][0])).toBeCloseTo(7, -0.5);
    expect(days(chartQuery.mock.lastCall[0])).toBeCloseTo(90, -0.5);
    expect(getTestRouter().push).not.toHaveBeenCalled();
    expect(getTestRouter().replace).not.toHaveBeenCalled();
  });

  // A rate reads best as a line, and choosing bars for traffic charts must not change that.
  test('draws conversion over time as a line until the toggle is changed', async () => {
    setItem(CHART_TYPE_CONFIG, 'bar');
    removeItem(CONVERSION_CHART_TYPE_CONFIG);

    try {
      const { user } = renderGoal();
      const dialog = await screen.findByRole('dialog', { name: 'Signups' });
      const toggle = (name: string) => within(dialog).getByRole('button', { name });

      expect(toggle('Line chart')).toHaveAttribute('aria-pressed', 'true');

      await user.click(toggle('Bar chart'));

      expect(toggle('Bar chart')).toHaveAttribute('aria-pressed', 'true');
    } finally {
      removeItem(CHART_TYPE_CONFIG);
      removeItem(CONVERSION_CHART_TYPE_CONFIG);
    }
  });
});
