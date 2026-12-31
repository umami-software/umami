import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { render } from '@/test/render';
import { ReplayCard } from './ReplayCard';

describe('ReplayCard', () => {
  test('opens the replay and shows where, how long and how much the visitor did', () => {
    render(
      <ReplayCard
        href="/websites/site-1/replays?replay=visit-1"
        sessionHref="/websites/site-1/replays?session=session-1"
        replay={{
          id: 'visit-1',
          sessionId: 'session-1',
          duration: 248000,
          eventCount: 2634,
          country: 'PL',
          city: 'Lodz',
          browser: 'ios',
          os: 'iOS',
          device: 'mobile',
          createdAt: new Date().toISOString(),
        }}
      />,
    );

    // The card opens the replay: the list is for picking a replay to watch.
    expect(screen.getByRole('link', { name: /^Play/ })).toHaveAttribute(
      'href',
      '/websites/site-1/replays?replay=visit-1',
    );
    // The avatar still opens the visitor's session, as it does in the table view.
    expect(screen.getByRole('link', { name: 'Session' })).toHaveAttribute(
      'href',
      '/websites/site-1/replays?session=session-1',
    );
    expect(screen.getByText(/^Lodz, /)).toBeInTheDocument();
    expect(screen.getByText('4:08')).toBeInTheDocument();
    expect(screen.getByText('2.63k')).toBeInTheDocument();
  });
});
