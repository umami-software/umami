import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';

const mocks = vi.hoisted(() => ({ data: undefined as any }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({ timezone: 'UTC' }),
  useDateRange: () => ({ isAllTime: false, hasComparison: true }),
}));

vi.mock('@/components/hooks/queries/useWebsiteStatsQuery', () => ({
  useWebsiteStatsQuery: () => ({
    data: mocks.data,
    isLoading: false,
    isFetching: false,
    error: null,
  }),
}));

const noVisits = { pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0 };
const withVisits = { pageviews: 8, visitors: 4, visits: 4, bounces: 1, totaltime: 240 };

function getTitles(container: HTMLElement) {
  return Array.from(container.querySelectorAll('[title]'), element =>
    element.getAttribute('title'),
  );
}

test.each([
  ['neither period has visits', noVisits, noVisits],
  ['only the current period has visits', withVisits, noVisits],
  ['only the previous period has visits', noVisits, withVisits],
])('tooltips never show NaN when %s', (_, current, comparison) => {
  mocks.data = { ...current, comparison };
  const { container } = render(<WebsiteMetricsBar websiteId="website" />);

  expect(getTitles(container)).toHaveLength(10);
  expect(getTitles(container).join(' ')).not.toContain('NaN');
});

test('bounce rate and visit duration show no change without visits to compare to', () => {
  mocks.data = { ...withVisits, comparison: noVisits };
  render(<WebsiteMetricsBar websiteId="website" />);

  expect(screen.getByText('25%')).toBeInTheDocument();
  expect(screen.getByText('1m')).toBeInTheDocument();
  expect(screen.getAllByText('0%')).toHaveLength(2);
});

test('bounce rate and visit duration are compared when both periods have visits', () => {
  mocks.data = { ...withVisits, comparison: { ...withVisits, bounces: 2, totaltime: 120 } };
  const { container } = render(<WebsiteMetricsBar websiteId="website" />);

  expect(getTitles(container).slice(-4)).toEqual(['25', '-25%', '60', '30s ']);
});
