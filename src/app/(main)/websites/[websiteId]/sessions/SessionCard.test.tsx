import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { render } from '@/test/render';
import { SessionCard } from './SessionCard';

describe('SessionCard', () => {
  test('links to the session and shows location, stats and device details', () => {
    render(
      <SessionCard
        href="/websites/site-1/sessions/abc"
        session={{
          id: 'abc',
          visits: 3,
          views: 12400,
          events: 0,
          country: 'US',
          city: 'Portland',
          browser: 'chrome',
          os: 'Mac OS',
          device: 'desktop',
          createdAt: new Date().toISOString(),
        }}
      />,
    );

    expect(screen.getByRole('link')).toHaveAttribute('href', '/websites/site-1/sessions/abc');
    expect(screen.getByText(/^Portland, /)).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('12.4k')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  test('shows only the country when there is no city', () => {
    render(<SessionCard href="/s/xyz" session={{ id: 'xyz', country: 'DE' }} />);

    expect(screen.getByRole('link').textContent).not.toContain(',');
  });
});
