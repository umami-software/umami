import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { ShareContext } from '@/app/share/ShareProvider';
import type { GoalOverviewItem } from '@/components/hooks';
import { ENTITY_TYPE } from '@/lib/constants';
import { render } from '@/test/render';
import { GoalsTable } from './GoalsTable';

// Rows arrive with their stats from the goal list endpoint, so the table makes no requests.
const goals = [
  {
    id: 'goal-1',
    name: 'Signups',
    parameters: { type: 'event', value: 'signup' },
    stats: { num: 300, total: 1200 },
  },
] as GoalOverviewItem[];

describe('GoalsTable', () => {
  test('shows each goal on one row with its conversion', () => {
    render(<GoalsTable websiteId="website-1" data={goals} />, {
      route: '/websites/website-1/goals',
    });

    expect(screen.getByText('signup')).toBeInTheDocument();
    expect(screen.getByText('300 / 1.20k')).toBeInTheDocument();
    expect(screen.getByText('25%')).toBeInTheDocument();
  });

  test('shows a dash for a goal without stats', () => {
    render(<GoalsTable websiteId="website-1" data={[{ ...goals[0], stats: null }]} />, {
      route: '/websites/website-1/goals',
    });

    expect(screen.getAllByText('-')).toHaveLength(2);
    expect(screen.queryByText('25%')).not.toBeInTheDocument();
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
    render(
      <ShareContext.Provider
        value={{
          slug: 'slug',
          shareId: 'share-1',
          shareType: ENTITY_TYPE.website,
          token: 'token',
          parameters: { goals: true },
        }}
      >
        <GoalsTable websiteId="website-1" data={goals} />
      </ShareContext.Provider>,
      {
        route: '/share/slug/goals',
      },
    );

    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
