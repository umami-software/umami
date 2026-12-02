import { screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render } from '@/test/render';
import { GoalModal } from './GoalExpandedView';

vi.mock('@/components/charts/Chart', () => ({ Chart: () => null }));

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
    useGoalChartQuery: () => ({ data: [], isLoading: false, error: null }),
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
    route: `/websites/website-1/goals?date=7d&goal=${goal}`,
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
    expect(within(dialog).getAllByText('25%')).toHaveLength(2);
    expect(within(dialog).getByText('1.20k → 300')).toBeInTheDocument();
    // 420 completions by 300 converted visitors.
    expect(within(dialog).getByText('420')).toBeInTheDocument();
    expect(within(dialog).getByText('1.4 per visitor')).toBeInTheDocument();
    expect(within(dialog).getByText('1m 11s')).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Closing keeps the rest of the URL, such as the date range.
    expect(getTestRouter().replace).toHaveBeenCalledWith('/websites/website-1/goals?date=7d', {
      scroll: false,
    });
  });

  // A link to a deleted goal must explain itself rather than show an empty dialog.
  test('shows a deleted goal as unavailable', async () => {
    renderGoal('goal-deleted');

    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Goal unavailable')).toBeInTheDocument();
  });

  // Breakdown is the default tab, and small rates keep a decimal so they don't read as 0%.
  test('breaks conversion down by session attribute', async () => {
    renderGoal();

    const dialog = await screen.findByRole('dialog', { name: 'Signups' });

    expect(within(dialog).getByRole('tab', { name: 'Breakdown' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      within(within(dialog).getByRole('tabpanel'))
        .getAllByText(/^[\d.]+%$/)
        .map(el => el.textContent),
    ).toEqual(['25%', '0.5%']);
  });
});
