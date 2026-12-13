import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { render } from '@/test/render';
import { WebsiteCard } from './WebsiteCard';

describe('WebsiteCard', () => {
  test('omits the domain subtitle when it matches the website name', () => {
    render(
      <WebsiteCard
        id="site-1"
        name="umami.is"
        domain="umami.is"
        total={14724}
        values={[1000, 2000, 1500]}
      />,
    );

    expect(screen.getAllByText('umami.is')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'umami.is' })).toHaveAttribute(
      'href',
      '/websites/site-1',
    );
    expect(screen.getByText('14.7k')).toBeInTheDocument();
  });

  test('shows the domain subtitle when it differs from the website name', () => {
    render(
      <WebsiteCard
        id="site-2"
        name="mikev.dev - old"
        domain="old.mikev.dev"
        total={0}
        values={[0, 0, 0]}
      />,
    );

    expect(screen.getByText('mikev.dev - old')).toBeInTheDocument();
    expect(screen.getByText('old.mikev.dev')).toBeInTheDocument();
    expect(screen.getByText('0')).toBeInTheDocument();
  });

  test('renders a primary line chart when active and a muted mid-level line when empty', () => {
    const { container, rerender } = render(
      <WebsiteCard
        id="site-3"
        name="mikev.dev"
        domain="mikev.dev"
        total={3}
        values={[0, 1, 2, 0]}
      />,
    );

    expect(container.querySelector('svg')).not.toHaveAttribute('data-empty');
    expect(container.querySelectorAll('svg path')).toHaveLength(2);
    expect(container.querySelector('svg path[stroke="var(--primary)"]')).not.toBeNull();

    rerender(
      <WebsiteCard
        id="site-3"
        name="mikev.dev"
        domain="mikev.dev"
        total={0}
        values={[0, 0, 0, 0]}
      />,
    );

    expect(container.querySelector('svg')).toHaveAttribute('data-empty', 'true');
    expect(container.querySelectorAll('svg path')).toHaveLength(2);
    expect(container.querySelector('svg path[stroke="var(--muted-foreground)"]')).not.toBeNull();
  });

  test('renders the edit action link when showActions is enabled', () => {
    render(
      <WebsiteCard
        id="site-4"
        name="mikev.dev"
        domain="mikev.dev"
        total={1}
        values={[1]}
        showActions
      />,
    );

    expect(screen.getByRole('button', { name: 'Edit' })).toHaveAttribute(
      'href',
      '/websites/site-4/settings',
    );
  });
});
