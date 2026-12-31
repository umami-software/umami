import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterBar } from './FilterBar';

const mocks = vi.hoisted(() => ({
  query: {} as Record<string, string>,
  pathname: '/websites/website-1',
  segmentQuery: {} as any,
  cohortQuery: {} as any,
  replace: vi.fn(),
  push: vi.fn(),
  updateParams: vi.fn(),
  share: null as any,
}));

vi.mock('@/app/(main)/websites/[websiteId]/segments/SegmentEditForm', () => ({
  SegmentEditForm: () => null,
}));

vi.mock('@/components/input/FilterEditForm', () => ({
  getReplayMinDuration: () => '',
}));

vi.mock('@/components/hooks', () => ({
  useFilters: () => ({
    filters: [],
    eventPropertyFilters: [],
    sessionPropertyFilters: [],
    segment: mocks.query.segment,
    cohort: mocks.query.cohort,
    match: undefined,
    operatorLabels: { eq: 'is' },
  }),
  useFormat: () => ({ formatValue: (value: string) => value }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: { segment: 'Segment', cohort: 'Cohort', remove: 'Remove', clearAll: 'Clear all' },
  }),
  useMobile: () => ({ isMobile: false }),
  useShare: () => mocks.share,
  useNavigation: () => ({
    router: { push: mocks.push, replace: mocks.replace },
    pathname: mocks.pathname,
    query: mocks.query,
    updateParams: mocks.updateParams,
    replaceParams: () => mocks.pathname,
  }),
  useWebsiteSegmentQuery: (_websiteId: string, segmentId: string) =>
    segmentId === mocks.query.segment ? mocks.segmentQuery : mocks.cohortQuery,
}));

function queryResult(overrides: Record<string, any> = {}) {
  return { data: undefined, isLoading: false, isError: false, error: null, ...overrides };
}

beforeEach(() => {
  mocks.query = {};
  mocks.pathname = '/websites/website-1';
  mocks.segmentQuery = queryResult();
  mocks.cohortQuery = queryResult();
  mocks.share = null;
  mocks.replace.mockReset();
  mocks.push.mockReset();
  mocks.updateParams.mockReset().mockImplementation((params: Record<string, any>) => params);
});

test('removes a deleted segment from the URL and does not show its raw ID', () => {
  mocks.query = { segment: 'deleted-segment', cohort: 'cohort-1', path: 'eq./blog' };
  mocks.segmentQuery = queryResult({
    isError: true,
    error: Object.assign(new Error('Segment not found'), { status: 404 }),
  });
  mocks.cohortQuery = queryResult({ data: { name: 'Signup cohort' } });

  render(<FilterBar websiteId="website-1" />);

  expect(mocks.updateParams).toHaveBeenCalledTimes(1);
  expect(mocks.updateParams).toHaveBeenCalledWith({ segment: undefined });
  expect(mocks.replace).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('deleted-segment')).not.toBeInTheDocument();
  expect(screen.getByText('Signup cohort')).toBeInTheDocument();
});

test('removes the same deleted segment again when it reappears in the URL', () => {
  mocks.query = { segment: 'deleted-segment' };
  mocks.segmentQuery = queryResult({
    isError: true,
    error: Object.assign(new Error('Segment not found'), { status: 404 }),
  });

  const { rerender } = render(<FilterBar websiteId="website-1" />);

  expect(mocks.replace).toHaveBeenCalledTimes(1);

  // The cleanup replaced the URL, so the stale parameter is gone.
  mocks.query = {};
  mocks.segmentQuery = queryResult();
  rerender(<FilterBar websiteId="website-1" />);

  expect(mocks.replace).toHaveBeenCalledTimes(1);

  // Going back to an older history entry brings the same deleted ID back
  // without remounting FilterBar. It must be cleaned up again.
  mocks.query = { segment: 'deleted-segment' };
  mocks.segmentQuery = queryResult({
    isError: true,
    error: Object.assign(new Error('Segment not found'), { status: 404 }),
  });
  rerender(<FilterBar websiteId="website-1" />);

  expect(mocks.updateParams).toHaveBeenCalledTimes(2);
  expect(mocks.updateParams).toHaveBeenLastCalledWith({ segment: undefined });
  expect(mocks.replace).toHaveBeenCalledTimes(2);
  expect(screen.queryByText('deleted-segment')).not.toBeInTheDocument();
});

test('removes a deleted cohort from a share page URL and does not show its raw ID', () => {
  mocks.pathname = '/share/example/overview';
  mocks.share = { id: 'share-1' };
  mocks.query = { segment: 'segment-1', cohort: 'deleted-cohort', country: 'eq.US' };
  mocks.segmentQuery = queryResult({ data: { name: 'Blog readers' } });
  mocks.cohortQuery = queryResult({
    isError: true,
    error: Object.assign(new Error('Cohort not found'), { status: 404 }),
  });

  render(<FilterBar websiteId="website-1" />);

  expect(mocks.updateParams).toHaveBeenCalledTimes(1);
  expect(mocks.updateParams).toHaveBeenCalledWith({ cohort: undefined });
  expect(mocks.replace).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('deleted-cohort')).not.toBeInTheDocument();
  expect(screen.getByText('Blog readers')).toBeInTheDocument();
});

test('does not remove a segment while loading and shows its chip after a non-404 error', () => {
  mocks.query = { segment: 'segment-1' };
  mocks.segmentQuery = queryResult({ isLoading: true });

  const { rerender } = render(<FilterBar websiteId="website-1" />);

  expect(mocks.replace).not.toHaveBeenCalled();
  expect(screen.queryByText('segment-1')).not.toBeInTheDocument();

  mocks.segmentQuery = queryResult({
    isError: true,
    error: Object.assign(new Error('Server error'), { status: 500 }),
  });
  rerender(<FilterBar websiteId="website-1" />);

  expect(mocks.replace).not.toHaveBeenCalled();
  expect(screen.getByText('segment-1')).toBeInTheDocument();
});
