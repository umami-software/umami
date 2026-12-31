import { describe, expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { EventCard } from './EventCard';

const event = {
  sessionId: 'session-1',
  urlPath: '/pricing',
  hostname: 'example.com',
  country: 'PL',
  city: 'Warsaw',
  browser: 'firefox',
  device: 'laptop',
  createdAt: new Date().toISOString(),
};

describe('EventCard', () => {
  test('shows what happened and opens the visitor session', () => {
    render(
      <EventCard event={{ ...event, eventName: 'signup' }} sessionHref="?session=session-1" />,
    );

    expect(screen.getByText('signup')).toBeInTheDocument();
    expect(screen.getByText('Triggered event')).toBeInTheDocument();
    // A custom event has no page to open, so the session is the only link.
    expect(screen.getByRole('link')).toHaveAccessibleName(/^Session: Warsaw, /);
    expect(screen.getByRole('link')).toHaveAttribute('href', '?session=session-1');
  });

  test('links a page view to the page itself, as the table does', () => {
    render(<EventCard event={event} sessionHref="?session=session-1" />);

    expect(screen.getByText('Viewed page')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '/pricing' })).toHaveAttribute(
      'href',
      '//example.com/pricing',
    );
  });

  test('keeps the end of a long path visible, where similar pages differ', () => {
    const urlPath = '/teams/3a97e34a-7f9d-4de2-8754-ed81714b528d/websites/events';
    render(<EventCard event={{ ...event, urlPath }} sessionHref="?session=session-1" />);

    expect(screen.getByText('/websites/events')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: urlPath })).toHaveTextContent(urlPath);
  });
});
