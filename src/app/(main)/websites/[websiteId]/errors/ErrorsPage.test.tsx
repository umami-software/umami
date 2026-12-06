import { beforeEach, expect, test, vi } from 'vitest';
import { getTestRouter } from '@/test/navigation';
import { render, screen, userEvent } from '@/test/render';
import { ErrorIssuePage } from './[issueId]/ErrorIssuePage';
import { ErrorsPage } from './ErrorsPage';

const apiMocks = vi.hoisted(() => ({
  byPath: {} as Record<
    string,
    { data?: any; isLoading?: boolean; isFetching?: boolean; error?: any }
  >,
  patch: vi.fn(),
  valueCalls: [] as string[],
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({
    get: vi.fn(),
    patch: apiMocks.patch,
    useQuery: ({ queryKey, enabled = true }: { queryKey: any[]; enabled?: boolean }) => {
      const path = String(queryKey[2] ?? '');
      const params = queryKey[3] as Record<string, any> | undefined;
      if (enabled && path.endsWith('/values') && params?.type) {
        apiMocks.valueCalls.push(params.type);
      }
      if (!enabled) {
        return { data: undefined, isLoading: false, isFetching: false, error: null };
      }
      return (
        apiMocks.byPath[path] ?? {
          data: undefined,
          isLoading: false,
          isFetching: false,
          error: null,
        }
      );
    },
    useMutation: ({ mutationFn }: { mutationFn: (status: string) => unknown }) => ({
      mutate: mutationFn,
      isPending: false,
      error: null,
    }),
  }),
}));

vi.mock('@/components/hooks/useDateParameters', () => ({
  useDateParameters: () => ({
    startAt: Date.UTC(2026, 0, 1),
    endAt: Date.UTC(2026, 0, 7, 23, 59, 59),
  }),
}));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useTimezone: () => ({
    timezone: 'UTC',
    formatTimezoneDate: () => 'Jan 1, 2026, 10:00 AM',
  }),
  useDateRange: () => ({
    dateRange: {
      startDate: new Date('2026-01-01T00:00:00'),
      endDate: new Date('2026-01-07T23:59:59'),
      unit: 'day',
    },
  }),
}));

vi.mock('@/components/input/WebsiteDateFilter', () => ({
  WebsiteDateFilter: () => <div data-test="date-filter" />,
}));

vi.mock('@/app/(main)/websites/[websiteId]/sessions/SessionModal', () => ({
  SessionModal: () => null,
}));

vi.mock('@/components/charts/BarChart', () => ({
  BarChart: ({ chartType, loading }: { chartType?: string; loading?: boolean }) => (
    <div data-test="errors-chart">
      {chartType} {loading ? 'loading' : 'ready'}
    </div>
  ),
}));

beforeEach(() => {
  vi.clearAllMocks();
  apiMocks.valueCalls = [];
  apiMocks.byPath = {
    '/stats': {
      data: {
        occurrences: 1500,
        visits: 240,
        issues: 12,
        series: [{ date: '2026-01-01', occurrences: 1500 }],
      },
      isLoading: false,
      isFetching: false,
      error: null,
    },
    '': {
      data: {
        data: [
          {
            id: 'issue-1',
            title: 'TypeError: Cannot read properties of undefined',
            status: 'unresolved',
            occurrences: 1500,
            visits: 240,
            firstSeen: '2026-01-01T00:00:00Z',
            lastSeen: '2026-01-02T00:00:00Z',
          },
        ],
        count: 1,
        page: 1,
        pageSize: 25,
      },
      isLoading: false,
      isFetching: false,
      error: null,
    },
    '/issue-1': {
      data: {
        id: 'issue-1',
        title: 'TypeError: Cannot read properties of undefined',
        status: 'unresolved',
        canUpdate: true,
        occurrences: 1500,
        visits: 240,
        issues: 1,
        series: [{ date: '2026-01-01', occurrences: 1500 }],
      },
      isLoading: false,
      isFetching: false,
      error: null,
    },
    '/issue-1/events': {
      data: {
        data: [
          {
            id: 'evt-1',
            createdAt: '2026-01-01T10:00:00Z',
            urlPath: '/checkout',
            release: '1.2.0',
            environment: 'production',
            browser: 'chrome',
          },
        ],
        count: 1,
        page: 1,
        pageSize: 25,
      },
      isLoading: false,
      isFetching: false,
      error: null,
    },
    '/issue-1/events/evt-1': {
      data: {
        id: 'evt-1',
        sessionId: 'sess-1',
        replayId: 'rep-1',
        urlPath: '/checkout',
        release: '1.2.0',
        environment: 'production',
        browser: 'chrome',
        os: 'Mac OS',
        device: 'desktop',
        handled: false,
        name: 'TypeError',
        message: 'Cannot read properties of undefined',
        stack: 'TypeError: boom\n  at checkout.ts:10',
        tags: { region: 'us-east' },
      },
      isLoading: false,
      isFetching: false,
      error: null,
    },
  };
});

test('renders ErrorsPage stats, chart type toggle, status SegmentedControl, and lazy filters', async () => {
  const user = userEvent.setup();

  render(<ErrorsPage websiteId="site-1" />);

  expect(screen.getByTestId('date-filter')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  expect(screen.getAllByText('1.50k').length).toBeGreaterThan(0);
  expect(screen.getByText('12')).toBeInTheDocument(); // Issues card
  expect(screen.getByRole('heading', { name: 'Issues' })).toBeInTheDocument();
  // Does not eagerly fire /values queries until Filter dialog is opened
  expect(apiMocks.valueCalls).toHaveLength(0);

  // Issue link clears search param so list search does not leak into detail page
  const issueLink = screen.getByRole('link', { name: /TypeError/ });
  expect(issueLink.getAttribute('href')).toContain('/websites/site-1/errors/issue-1');
  expect(issueLink.getAttribute('href')).not.toContain('search=');

  // Switch chart type
  await user.click(screen.getByRole('button', { name: 'Line chart' }));
  expect(screen.getByTestId('errors-chart')).toHaveTextContent('line ready');

  // Switch status via SegmentedControl
  await user.click(screen.getByRole('button', { name: 'Resolved' }));
  expect(getTestRouter().replace).toHaveBeenCalledWith(expect.stringContaining('status=resolved'), {
    scroll: false,
  });
});

test('renders standard empty state when no errors are found and inline skeletons while loading', () => {
  apiMocks.byPath['/stats'] = { data: undefined, isLoading: true, isFetching: true, error: null };
  apiMocks.byPath[''] = {
    data: { data: [], count: 0, page: 1, pageSize: 25 },
    isLoading: false,
    isFetching: false,
    error: null,
  };

  render(<ErrorsPage websiteId="site-1" />);

  expect(screen.getAllByTestId('metric-skeleton')).toHaveLength(3);
  expect(screen.getByText('No data available.')).toBeInTheDocument();
});

test('renders active filter chips in FilterBar style on their own row and clears them', async () => {
  const user = userEvent.setup();

  render(<ErrorsPage websiteId="site-1" />, { route: '/?browser=chrome&release=1.2.0' });

  expect(screen.getByRole('button', { name: 'Filter' })).toBeInTheDocument();
  expect(screen.getByText('Chrome')).toBeInTheDocument();
  expect(screen.getByText('1.2.0')).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Remove Release' }));

  expect(getTestRouter().replace).toHaveBeenCalledWith(
    expect.not.stringContaining('release=1.2.0'),
    { scroll: false },
  );

  await user.click(screen.getByRole('button', { name: 'Clear all' }));

  expect(getTestRouter().replace).toHaveBeenLastCalledWith(
    expect.not.stringMatching(/browser=|release=/),
    { scroll: false },
  );
});

test('renders ErrorIssuePage without inline details and opens occurrence details in a modal', async () => {
  const user = userEvent.setup();

  const { unmount } = render(<ErrorIssuePage websiteId="site-1" issueId="issue-1" />);

  expect(screen.getByRole('heading', { name: /TypeError/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Occurrences' })).toBeInTheDocument();
  // Detail page omits the redundant "Issues: 1" card and keeps details closed until clicked
  expect(screen.queryByText('Issues')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Occurrence details' })).not.toBeInTheDocument();

  // Occurrence timestamp links to ?occurrence=evt-1
  expect(screen.getByRole('link', { name: /2026/ })).toHaveAttribute(
    'href',
    expect.stringContaining('occurrence=evt-1'),
  );

  // Status mutation action
  await user.click(screen.getByRole('button', { name: 'Resolve' }));
  expect(apiMocks.patch).toHaveBeenCalledWith('/websites/site-1/errors/issue-1', {
    status: 'resolved',
  });
  unmount();

  // Opening with ?occurrence=evt-1 renders Occurrence details in a modal
  render(<ErrorIssuePage websiteId="site-1" issueId="issue-1" />, {
    route: '/?occurrence=evt-1',
  });

  expect(screen.getByRole('heading', { name: 'Occurrence details' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View session' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'View replay' })).toBeInTheDocument();
  expect(screen.getByText(/TypeError: boom/)).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Close' }));
  expect(getTestRouter().replace).toHaveBeenCalledWith(expect.not.stringContaining('occurrence='), {
    scroll: false,
  });
});

test('guards downstream sections when issue fails to load', () => {
  apiMocks.byPath['/issue-1'] = {
    data: undefined,
    isLoading: false,
    isFetching: false,
    error: new Error('Not found'),
  };

  render(<ErrorIssuePage websiteId="site-1" issueId="issue-1" />);

  expect(screen.getByText('Something went wrong.')).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Occurrences' })).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Occurrence details' })).not.toBeInTheDocument();
});
