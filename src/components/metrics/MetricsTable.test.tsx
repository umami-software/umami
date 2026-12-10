import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { MetricsTable } from './MetricsTable';

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsiteMetricsQuery: () => ({
    data: [{ x: '/login', y: 120 }],
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

describe('MetricsTable', () => {
  test('renders default column headers for metric types when title and metric are omitted', () => {
    const { rerender } = render(<MetricsTable websiteId="site-1" type="path" />);

    expect(screen.getByText('Path')).toBeInTheDocument();
    expect(screen.getByText('Visitors')).toBeInTheDocument();

    rerender(<MetricsTable websiteId="site-1" type="event" />);

    expect(screen.getByText('Event')).toBeInTheDocument();
    expect(screen.getByText('Count')).toBeInTheDocument();
  });

  test('respects explicit title and metric props', () => {
    render(<MetricsTable websiteId="site-1" type="referrer" title="Domain" metric="Clicks" />);

    expect(screen.getByText('Domain')).toBeInTheDocument();
    expect(screen.getByText('Clicks')).toBeInTheDocument();
  });
});
