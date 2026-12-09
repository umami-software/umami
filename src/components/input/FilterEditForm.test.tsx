import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterEditForm } from './FilterEditForm';

const mockUseNavigation = vi.fn();

vi.mock('@/components/hooks', () => ({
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
}));

vi.mock('@/components/input/FieldFilters', () => ({
  FieldFilters: () => <div>FieldFilters</div>,
}));

vi.mock('@/components/input/SegmentFilters', () => ({
  SegmentFilters: () => <div>SegmentFilters</div>,
}));

vi.mock('@/components/property-data/PropertyFilters', () => ({
  PropertyFilters: ({ source }: { source: string }) => <div>{`${source} PropertyFilters`}</div>,
}));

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
