import { fireEvent } from '@testing-library/react';
import { fromZonedTime } from 'date-fns-tz';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { CompareTables } from './CompareTables';

const TIMEZONE = 'Asia/Tokyo';
const compareStart = new Date('2026-07-23T00:00:00');
const compareEnd = new Date('2026-07-23T19:07:00');
const metricsTableProps: Record<string, any>[] = [];
const metricsQuery: { data?: { x: string; y: number }[]; isPlaceholderData?: boolean } = {};
const navigationQuery: Record<string, string> = {};
const useWebsiteMetricsQueryMock = vi.fn((_websiteId: string, _params: Record<string, any>) => ({
  ...metricsQuery,
}));

const useDateRangeMock = vi.fn((_options?: { timezone?: string }) => ({
  dateRange: {
    startDate: new Date('2026-07-24T00:00:00'),
    endDate: new Date('2026-07-24T23:59:59.999'),
  },
  dateCompare: { compare: 'prev', startDate: compareStart, endDate: compareEnd },
}));

vi.mock('@/components/hooks', () => ({
  useDateRange: (options?: { timezone?: string }) => useDateRangeMock(options),
  useTimezone: () => ({ timezone: TIMEZONE, toUtc: (date: Date) => fromZonedTime(date, TIMEZONE) }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: new Proxy({}, { get: (_, key) => String(key) }),
  }),
  useNavigation: () => ({
    router: { push: vi.fn() },
    updateParams: () => '',
    query: navigationQuery,
  }),
  useLocale: () => ({ locale: 'en-US' }),
  useShare: () => null,
  useWebsiteMetricsQuery: (websiteId: string, params: Record<string, any>) =>
    useWebsiteMetricsQueryMock(websiteId, params),
}));

vi.mock('@/components/metrics/MetricsTable', () => ({
  MetricsTable: (props: Record<string, any>) => {
    metricsTableProps.push(props);
    return null;
  },
}));

beforeEach(() => {
  metricsTableProps.length = 0;
  metricsQuery.data = undefined;
  metricsQuery.isPlaceholderData = false;
  for (const key of Object.keys(navigationQuery)) {
    delete navigationQuery[key];
  }
});

// Regression test: the previous period used to be built from the browser's clock while the
// current period used the profile timezone, so the two windows were offset from each other.
test('queries the previous period in the profile timezone, like the current period', () => {
  render(<CompareTables websiteId="website-1" />);

  expect(useDateRangeMock).toHaveBeenCalledWith({ timezone: TIMEZONE });
  expect(metricsTableProps.find(props => props.params)?.params).toEqual({
    startAt: +fromZonedTime(compareStart, TIMEZONE),
    endAt: +fromZonedTime(compareEnd, TIMEZONE),
  });
});

describe('change badges', () => {
  const renderBadge = (row: { label: string; count: number }) => {
    render(<CompareTables websiteId="website-1" />);

    const { renderChange } = metricsTableProps.find(props => props.renderChange);

    // biome-ignore lint/complexity/noUselessFragments: render() takes an element and renderChange can return null
    return render(<>{renderChange(row, 0)}</>);
  };

  test('look up previous counts beyond the rows the previous table shows', () => {
    render(<CompareTables websiteId="website-1" />);

    expect(useWebsiteMetricsQueryMock).toHaveBeenCalledWith(
      'website-1',
      expect.objectContaining({ limit: 500, startAt: +fromZonedTime(compareStart, TIMEZONE) }),
    );
  });

  test('show the percent change', () => {
    metricsQuery.data = [{ x: '/pricing', y: 50 }];
    renderBadge({ label: '/pricing', count: 75 });

    expect(screen.getByText('50%')).toBeTruthy();
  });

  test('show 0% only when the count is unchanged', () => {
    metricsQuery.data = [{ x: '/pricing', y: 30 }];
    renderBadge({ label: '/pricing', count: 30 });

    expect(screen.getByText('0%')).toBeTruthy();
  });

  test('show changes under 1% as < 1% rather than rounding them to 0%', () => {
    metricsQuery.data = [{ x: '/', y: 1000 }];
    renderBadge({ label: '/', count: 1004 });

    expect(screen.getByText('< 1%')).toBeTruthy();
  });

  test('label rows with no previous visitors as new', () => {
    metricsQuery.data = [{ x: '/pricing', y: 30 }];
    renderBadge({ label: '/dpa', count: 28 });

    expect(screen.getByText('new')).toBeTruthy();
  });

  test('leave the change blank when the lookup was cut off before the row', () => {
    metricsQuery.data = Array.from({ length: 500 }, (_, i) => ({ x: `/page-${i}`, y: 500 - i }));
    const { container } = renderBadge({ label: '/dpa', count: 1 });

    expect(container.textContent).toBe('');
  });

  test('leave the change blank while the previous counts load', () => {
    metricsQuery.data = [{ x: '/old-view-row', y: 30 }];
    metricsQuery.isPlaceholderData = true;
    const { container } = renderBadge({ label: '/dpa', count: 28 });

    expect(container.textContent).toBe('');
  });
});

describe('view dropdown', () => {
  test('groups compare dimensions under the same section headers as filter sidenavs', () => {
    render(<CompareTables websiteId="website-1" />);

    fireEvent.click(screen.getByRole('combobox'));

    const sectionHeaders = Array.from(
      document.querySelectorAll('[data-slot="select-group-label"]'),
    ).map(el => el.textContent);

    expect(sectionHeaders).toEqual(['url', 'sources', 'location', 'environment', 'utm', 'other']);

    const groups = Array.from(document.querySelectorAll('[data-slot="select-group"]')).map(
      group => ({
        header: group.querySelector('[data-slot="select-group-label"]')?.textContent,
        options: Array.from(group.querySelectorAll('[data-slot="select-item"]')).map(
          item => item.textContent,
        ),
      }),
    );

    expect(groups).toEqual([
      { header: 'url', options: ['path'] },
      { header: 'sources', options: ['referrers', 'channels'] },
      { header: 'location', options: ['countries', 'regions', 'cities'] },
      { header: 'environment', options: ['browsers', 'os', 'devices', 'languages', 'screens'] },
      { header: 'utm', options: ['source', 'medium', 'campaign', 'content', 'term'] },
      { header: 'other', options: ['hostname', 'distinctId', 'tags', 'events'] },
    ]);
  });

  test('displays the full UTM label in the closed trigger while shortening it under the UTM header', () => {
    navigationQuery.view = 'utmSource';
    render(<CompareTables websiteId="website-1" />);

    expect(screen.getByRole('combobox').textContent).toContain('utmSource');
  });
});
