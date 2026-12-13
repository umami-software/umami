import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen, userEvent } from '@/test/render';
import { Attribution } from './Attribution';

const mockQuery = vi.hoisted(() => ({
  data: undefined as any,
  error: null as Error | null,
  isLoading: false,
  isFetching: false,
}));

vi.mock('@/components/hooks/queries/useAttributionQuery', () => ({
  useAttributionQuery: () => mockQuery,
}));

const BASE_PROPS = {
  websiteId: 'website-1',
  startDate: new Date('2026-01-01T00:00:00Z'),
  endDate: new Date('2026-01-07T23:59:59Z'),
  model: 'first-click',
  type: 'path',
  step: '/signup',
};

beforeEach(() => {
  mockQuery.data = {
    total: { visitors: 1200, visits: 1500, pageviews: 4200 },
    referrer: [{ name: 'google.com', value: 80 }],
    paidAds: [{ name: 'Google Ads', value: 40 }],
    utm_source: [{ name: 'newsletter', value: 60 }],
    utm_medium: [{ name: 'email', value: 60 }],
    utm_campaign: [{ name: 'launch', value: 50 }],
    utm_content: [{ name: 'hero', value: 20 }],
    utm_term: [{ name: 'analytics', value: 10 }],
  };
  mockQuery.error = null;
  mockQuery.isLoading = false;
  mockQuery.isFetching = false;
});

test('renders metrics bar and switches Sources and UTM ToggleTabs', async () => {
  const user = userEvent.setup();

  render(<Attribution {...BASE_PROPS} />);

  expect(screen.getByText('1.20k')).toBeInTheDocument();
  expect(screen.getByText('1.50k')).toBeInTheDocument();
  expect(screen.getByText('4.20k')).toBeInTheDocument();

  // Sources defaults to Referrers and switches to Paid ads
  expect(screen.getByRole('link', { name: 'google.com' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Paid ads' }));
  expect(await screen.findByText('Google Ads')).toBeInTheDocument();

  // UTM defaults to Source and switches across UTM tabs
  expect(screen.getByRole('link', { name: 'newsletter' })).toHaveAttribute(
    'href',
    expect.stringContaining('utmSource=eq.newsletter'),
  );
  await user.click(screen.getByRole('button', { name: 'Campaign' }));
  expect(await screen.findByRole('link', { name: 'launch' })).toHaveAttribute(
    'href',
    expect.stringContaining('utmCampaign=eq.launch'),
  );
});

test('renders inline metric skeletons and table loading state while fetching', () => {
  mockQuery.data = undefined;
  mockQuery.isLoading = true;
  mockQuery.isFetching = true;

  render(<Attribution {...BASE_PROPS} />);

  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(3);
  expect(screen.getByText('Sources')).toBeInTheDocument();
  expect(screen.getByText('UTM')).toBeInTheDocument();
});

test('renders ErrorMessage when the attribution query fails', () => {
  mockQuery.data = undefined;
  mockQuery.error = new Error('boom');

  render(<Attribution {...BASE_PROPS} />);

  expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
});
