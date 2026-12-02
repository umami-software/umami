import { screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { GoalsTable } from './GoalsTable';

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useGoalQuery: () => ({ data: { num: 300, total: 1200 }, isLoading: false, error: null }),
  };
});

const goals = [{ id: 'goal-1', name: 'Signups', parameters: { type: 'event', value: 'signup' } }];

describe('GoalsTable', () => {
  test('shows each goal on one row with its conversion', () => {
    render(<GoalsTable websiteId="website-1" data={goals} />, {
      route: '/websites/website-1/goals',
    });

    expect(screen.getByText('signup')).toBeInTheDocument();
    expect(screen.getByText('300 / 1.20k')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
  });

  // The detail opens over the list, keeping the date range and page it was opened from.
  test('links each goal to its detail on the same page', () => {
    render(<GoalsTable websiteId="website-1" data={goals} />, {
      route: '/websites/website-1/goals?date=7day&page=2',
    });

    expect(screen.getByRole('link', { name: 'Signups' })).toHaveAttribute(
      'href',
      '/websites/website-1/goals?date=7day&page=2&goal=goal-1',
    );
  });

  test('hides editing on share pages', () => {
    render(<GoalsTable websiteId="website-1" data={goals} />, {
      route: '/share/slug/goals',
    });

    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
