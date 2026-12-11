import { beforeEach, expect, test, vi } from 'vitest';
import { buildPath } from '@/lib/url';
import { render, screen } from '@/test/render';
import { WebsiteSelect } from './WebsiteSelect';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  query: vi.fn(),
  listData: undefined as { data: { id: string; name: string }[] } | undefined,
  websiteQuery: { data: undefined, isLoading: false, isFetching: false } as {
    data?: { id: string; name: string };
    isLoading?: boolean;
    isFetching?: boolean;
  },
}));

vi.mock('@/components/hooks/useApi', () => ({
  useApi: () => ({
    get: mocks.get,
    useQuery: (options: unknown) => {
      mocks.query(options);
      return { data: mocks.listData, isLoading: false };
    },
  }),
}));
vi.mock('@/components/hooks/useModified', () => ({ useModified: () => ({ modified: 0 }) }));
vi.mock('@/components/hooks/useNavigation', () => ({ useNavigation: () => ({ query: {} }) }));
vi.mock('@/components/hooks', async () => {
  const { useUserWebsitesQuery } = await import('@/components/hooks/queries/useUserWebsitesQuery');

  return {
    useLoginQuery: () => ({ user: { id: 'user-1' } }),
    useMessages: () => ({
      t: (value: string) => value,
      labels: { selectWebsite: 'Select website' },
      messages: { noResultsFound: 'No results found' },
    }),
    useWebsiteQuery: () => mocks.websiteQuery,
    useUserWebsitesQuery,
  };
});

beforeEach(() => {
  mocks.get.mockReset();
  mocks.query.mockReset();
  mocks.listData = undefined;
  mocks.websiteQuery = { data: undefined, isLoading: false, isFetching: false };
});

async function requestedPath() {
  await mocks.query.mock.lastCall[0].queryFn();
  const [url, params] = mocks.get.mock.lastCall;

  return buildPath(url, params);
}

test('requests team websites when includeTeams is true', async () => {
  render(<WebsiteSelect includeTeams onChange={vi.fn()} />);

  expect(await requestedPath()).toBe(
    '/users/user-1/websites?search=&pageSize=100&includeTeams=true',
  );
});

test('omits includeTeams from the request when it is false', async () => {
  render(<WebsiteSelect includeTeams={false} onChange={vi.fn()} />);

  expect(await requestedPath()).toBe('/users/user-1/websites?search=&pageSize=100');
});

test('requests only the selected team websites inside a team', async () => {
  render(<WebsiteSelect teamId="team-1" includeTeams={false} onChange={vi.fn()} />);

  expect(await requestedPath()).toBe('/teams/team-1/websites?search=&pageSize=100');
});

test('shows a skeleton instead of placeholder while switching to a website that is still fetching', () => {
  mocks.websiteQuery = {
    data: { id: 'website-1', name: 'Old Site' },
    isLoading: false,
    isFetching: true,
  };

  const { container } = render(<WebsiteSelect websiteId="website-2" onChange={vi.fn()} />);

  expect(screen.queryByText('Select website')).not.toBeInTheDocument();
  expect(screen.queryByText('Old Site')).not.toBeInTheDocument();
  expect(container.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
});

test('uses the matching website name from the list immediately while the detail query fetches', () => {
  mocks.listData = { data: [{ id: 'website-2', name: 'New Site' }] };
  mocks.websiteQuery = {
    data: { id: 'website-1', name: 'Old Site' },
    isLoading: false,
    isFetching: true,
  };

  render(<WebsiteSelect websiteId="website-2" onChange={vi.fn()} />);

  expect(screen.getByText('New Site')).toBeInTheDocument();
  expect(screen.queryByText('Select website')).not.toBeInTheDocument();
});
