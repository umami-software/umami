import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { MetricsTable } from './MetricsTable';

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWebsiteMetricsQuery: (_websiteId: string, { type }: { type: string }) => ({
    // The API ignores the limit for channels
    data: type === 'channel' ? CHANNELS.map(x => ({ x, y: 10 })) : [{ x: '/login', y: 120 }],
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

const CHANNELS = [
  'direct',
  'organicSearch',
  'referral',
  'organicSocial',
  'llm',
  'email',
  'paidAds',
  'organicVideo',
  'organicShopping',
  'sms',
  'affiliate',
];

describe('MetricsTable', () => {
  test('shows no more channels than the limit, each as a share of all channels', () => {
    render(<MetricsTable websiteId="site-1" type="channel" limit={10} />);

    // 1 of 11 equal channels is 9%. It would read 10% if the share came from the shown rows only.
    expect(screen.getAllByText('9%')).toHaveLength(10);
    expect(screen.queryByText('Affiliate')).not.toBeInTheDocument();
  });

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
