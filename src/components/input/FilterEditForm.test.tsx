import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterEditForm } from './FilterEditForm';

const mockUseNavigation = vi.fn();
const mockUseBoard = vi.fn();
const mockUseShare = vi.fn();

vi.mock('@/components/hooks', () => ({
  useBoard: () => mockUseBoard(),
  useFilters: () => ({
    filters: [],
    eventPropertyFilters: [],
    sessionPropertyFilters: [],
  }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      fields: 'Fields',
      segments: 'Segments',
      cohorts: 'Cohorts',
      eventProperties: 'Event Properties',
      sessionData: 'Session Properties',
      replay: 'Replay',
      minDurationSeconds: 'Min duration (seconds)',
      reset: 'Reset',
      cancel: 'Cancel',
      apply: 'Apply',
    },
    messages: {
      replayMinDurationDescription: 'Only show replays at least this long.',
    },
  }),
  useMobile: () => ({ isMobile: false }),
  useNavigation: () => mockUseNavigation(),
  useShare: () => mockUseShare(),
}));

vi.mock('@/components/input/FieldFilters', () => ({
  FieldFilters: ({ exclude }: { exclude: string[] }) => (
    <div>{`FieldFilters without ${exclude.join(',')}`}</div>
  ),
}));

vi.mock('@/components/input/SegmentFilters', () => ({
  SegmentFilters: () => <div>SegmentFilters</div>,
}));

vi.mock('@/components/property-data/PropertyFilters', () => ({
  PropertyFilters: ({ source }: { source: string }) => <div>{`${source} PropertyFilters`}</div>,
}));

// A segment or cohort belongs to one website, so applying it to a board's other sources breaks them.
test.each([
  ['several websites', 'mixed', ['website:w1', 'website:w2'], false],
  ['a website and a pixel', 'mixed', ['website:w1', 'pixel:p1'], false],
  ['one website in every panel', 'mixed', ['website:w1', 'website:w1'], true],
  ['one selected website, with old panel ids', 'website', ['website:w1', 'website:w2'], true],
])(
  'offers segments and cohorts on a board only when they fit every panel: %s',
  (_, type, entities, visible) => {
    mockUseNavigation.mockReturnValue({ pathname: '/boards/test', query: {} });
    mockUseBoard.mockReturnValueOnce({
      board: {
        type,
        parameters: {
          rows: [
            {
              id: 'row-1',
              columns: entities.map((entity, index) => {
                const [entityType, entityId] = entity.split(':');
                return {
                  id: `column-${index}`,
                  component: { type: 'MetricsTable', entityType, entityId },
                };
              }),
            },
          ],
        },
      },
    });

    render(<FilterEditForm websiteId="w1" />);

    expect(screen.queryAllByRole('tab', { name: 'Segments' })).toHaveLength(visible ? 1 : 0);
    expect(screen.queryAllByRole('tab', { name: 'Cohorts' })).toHaveLength(visible ? 1 : 0);
    expect(screen.getByRole('tab', { name: 'Fields' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
  },
);

test('shows event and session property tabs on the events page', () => {
  mockUseNavigation.mockReturnValue({
    pathname: '/websites/test/events',
    query: {},
  });

  render(<FilterEditForm websiteId="test-website" />);

  expect(screen.getByRole('tab', { name: 'Event Properties' })).toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Replay' })).not.toBeInTheDocument();
});

test('hides the event property tab outside the events page', () => {
  mockUseNavigation.mockReturnValue({
    pathname: '/websites/test/sessions',
    query: {},
  });

  render(<FilterEditForm websiteId="test-website" />);

  expect(screen.queryByRole('tab', { name: 'Event Properties' })).not.toBeInTheDocument();
  expect(screen.queryByRole('tab', { name: 'Replay' })).not.toBeInTheDocument();
  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
});

// The server ignores these filters on such a share, so offering them would show unfiltered numbers.
test('offers visitor filters on a share only when it includes Sessions', () => {
  mockUseNavigation.mockReturnValue({ pathname: '/share/test', query: {} });
  mockUseShare.mockReturnValueOnce({ parameters: { overview: true, sessions: false } });

  const { unmount } = render(<FilterEditForm websiteId="test-website" />);

  expect(screen.queryByRole('tab', { name: 'Session Properties' })).not.toBeInTheDocument();
  expect(screen.getByText(/^FieldFilters without .*distinctId/)).toBeInTheDocument();
  unmount();

  mockUseShare.mockReturnValueOnce({ parameters: { overview: true, sessions: true } });
  render(<FilterEditForm websiteId="test-website" />);

  expect(screen.getByRole('tab', { name: 'Session Properties' })).toBeInTheDocument();
  expect(screen.queryByText(/^FieldFilters without .*distinctId/)).not.toBeInTheDocument();
});

test('shows the Replay tab on the replays page and applies minDuration changes', async () => {
  const onChange = vi.fn();
  mockUseNavigation.mockReturnValue({
    pathname: '/websites/test/replays',
    query: {},
  });

  const { user } = render(<FilterEditForm websiteId="test-website" onChange={onChange} />);

  await user.click(screen.getByRole('tab', { name: 'Replay' }));
  const input = screen.getByLabelText('Min duration (seconds)');
  expect(input).toHaveValue('5');

  await user.clear(input);
  await user.type(input, '15');
  await user.click(screen.getByRole('button', { name: 'Apply' }));

  expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ minDuration: 15 }));
});
