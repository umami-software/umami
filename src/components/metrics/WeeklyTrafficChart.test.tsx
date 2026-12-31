import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { WeeklyTrafficChart } from './WeeklyTrafficChart';
import chartStyles from './WeeklyTrafficChart.module.css';

const mocks = vi.hoisted(() => ({ query: null as any, params: [] as any[] }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useWeeklyTrafficQuery: (_websiteId: string, params: any) => {
    mocks.params.push(params);
    return mocks.query;
  },
}));

function week(fill: (day: number, hour: number) => number) {
  return Array.from({ length: 7 }, (_, day) =>
    Array.from({ length: 24 }, (_, hour) => fill(day, hour)),
  );
}

beforeEach(() => {
  mocks.query = { data: undefined, isLoading: false, isFetching: false, error: null };
  mocks.params = [];
});

test('asks for the selected metric', () => {
  render(<WeeklyTrafficChart websiteId="website-1" type="views" />);

  expect(mocks.params.at(-1)).toEqual({ type: 'views' });
});

test('draws every day on one scale', () => {
  // Monday peaks at 100 and Sunday at 10, so Sunday's bar is a tenth of Monday's, not full height.
  mocks.query = {
    data: week((day, hour) => (hour === 9 ? (day === 1 ? 100 : 10) : 0)),
    isLoading: false,
    isFetching: false,
    error: null,
  };
  const { container } = render(<WeeklyTrafficChart websiteId="website-1" />);
  const heights = [...container.querySelectorAll<HTMLElement>(`.${chartStyles.bar}`)].map(
    bar => bar.style.height,
  );

  expect(heights).toHaveLength(7);
  expect(heights).toContain('100%');
  expect(heights.filter(height => height === '10%')).toHaveLength(6);
});

test('shows each day total beside its row', () => {
  mocks.query = {
    data: week(day => (day === 2 ? 50 : 1)),
    isLoading: false,
    isFetching: false,
    error: null,
  };
  render(<WeeklyTrafficChart websiteId="website-1" />);

  expect(screen.getByText('1.20k')).toBeInTheDocument();
  expect(screen.getAllByText('24')).toHaveLength(6);
});

test('draws no bar for an hour with no traffic', () => {
  mocks.query = { data: week(() => 0), isLoading: false, isFetching: false, error: null };
  const { container } = render(<WeeklyTrafficChart websiteId="website-1" />);

  expect(container.querySelectorAll(`.${chartStyles.bar}`)).toHaveLength(0);
});

test('shows a full-height placeholder track for every hour while loading', () => {
  mocks.query = { data: undefined, isLoading: true, isFetching: false, error: null };
  render(<WeeklyTrafficChart websiteId="website-1" />);
  const tracks = screen.getAllByTestId('weekly-traffic-skeleton');

  expect(tracks).toHaveLength(7 * 24);
  expect(tracks.every(track => track.classList.contains(chartStyles.placeholder))).toBe(true);
});

test('renders header labels and start, intermediate, and final hour labels on the x-axis', () => {
  mocks.query = { data: week(() => 0), isLoading: false, isFetching: false, error: null };
  render(<WeeklyTrafficChart websiteId="website-1" />);

  expect(screen.getByText('Day')).toBeInTheDocument();
  expect(screen.getByText('Visitors')).toBeInTheDocument();
  expect(screen.getByText('12am')).toBeInTheDocument();
  expect(screen.getByText('6am')).toBeInTheDocument();
  expect(screen.getByText('12pm')).toBeInTheDocument();
  expect(screen.getByText('6pm')).toBeInTheDocument();
  expect(screen.getByText('11pm')).toBeInTheDocument();
});
