import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { AnnotationsModal } from './AnnotationsModal';

const mockUseWebsiteAnnotationsQuery = vi.fn();

vi.mock('@/components/charts/ChartAnnotationMarkers', () => ({
  formatAnnotationDate: () => '',
}));

vi.mock('@/components/hooks', () => ({
  useLocale: () => ({ locale: 'en-US' }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      addNote: 'Add note',
      all: 'All',
      current: 'Current',
      date: 'Date',
      dateRange: 'date range',
      note: 'Note',
      notes: 'Notes',
    },
    messages: {
      noDataAvailable: 'No data available',
    },
  }),
  useMobile: () => ({ isMobile: false }),
  useNavigation: () => ({ router: { push: vi.fn() }, updateParams: vi.fn() }),
  useShare: () => null,
  useTimezone: () => ({ fromUtc: (date: Date) => date }),
  useWebsiteAnnotationsQuery: (...args: unknown[]) => mockUseWebsiteAnnotationsQuery(...args),
}));

beforeEach(() => {
  mockUseWebsiteAnnotationsQuery.mockClear();
  mockUseWebsiteAnnotationsQuery.mockReturnValue({
    data: { data: [], count: 0 },
    isLoading: false,
  });
});

test('defaults to the supplied date range and can show all notes', async () => {
  const { user } = render(
    <AnnotationsModal websiteId="website-1" range={{ startAt: 1000, endAt: 2000 }} />,
  );

  expect(mockUseWebsiteAnnotationsQuery).toHaveBeenLastCalledWith('website-1', {
    page: 1,
    pageSize: 20,
    startAt: 1000,
    endAt: 2000,
  });

  await user.click(screen.getByRole('radio', { name: 'All Notes' }));

  expect(mockUseWebsiteAnnotationsQuery).toHaveBeenLastCalledWith('website-1', {
    page: 1,
    pageSize: 20,
  });
});

test('shows placeholder rows under the table headers while loading', () => {
  // The heading, tabs and headers stay put, so the modal does not jump when the notes arrive.
  mockUseWebsiteAnnotationsQuery.mockReturnValue({ data: undefined, isLoading: true });
  const { container } = render(
    <AnnotationsModal websiteId="website-1" range={{ startAt: 1000, endAt: 2000 }} />,
  );

  expect(screen.getByRole('radio', { name: 'All Notes' })).toBeInTheDocument();
  expect(screen.getByText('Note')).toBeInTheDocument();
  expect(container.querySelectorAll('[data-slot="skeleton"]').length).toBeGreaterThan(0);
});

test('fills the modal body and keeps the loading height when there are no notes', () => {
  // Otherwise the modal shrinks or pins the empty state near the top above the footer.
  const { container } = render(
    <AnnotationsModal websiteId="website-1" range={{ startAt: 1000, endAt: 2000 }} />,
  );
  const empty = screen.getByText('No data available');
  const area = [...container.querySelectorAll<HTMLElement>('*')].find(
    element => element.style.getPropertyValue('--zen-base-min-height') === '228px',
  );

  expect(area).toBeDefined();
  expect(area).toContainElement(empty);
  expect(area).toHaveStyle({ flexGrow: '1' });
});
