import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { WebsitesPage } from './WebsitesPage';

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  query: {} as Record<string, string>,
}));

vi.mock('@/components/hooks', () => ({
  useLoginQuery: () => ({ user: { id: 'user-1', role: 'user' } }),
  useMessages: () => ({ t: (value: string) => value, labels: { websites: 'Websites' } }),
  useNavigation: () => ({
    teamId: undefined,
    query: mocks.query,
    router: { push: mocks.push },
    updateParams: (params: Record<string, string | number>) =>
      `/websites?${new URLSearchParams({ ...mocks.query, ...params } as any).toString()}`,
  }),
  useTeamMembersQuery: () => ({ data: undefined }),
  useUserTeamsQuery: () => ({ data: { count: 1 } }),
}));

vi.mock('@/components/common/PageBody', () => ({
  PageBody: ({ children }: any) => children,
}));
vi.mock('@/components/common/PageHeader', () => ({
  PageHeader: ({ children }: any) => children,
}));
vi.mock('@/components/common/Panel', () => ({ Panel: ({ children }: any) => children }));
vi.mock('./WebsiteAddButton', () => ({ WebsiteAddButton: () => null }));

// Expose the toggle callback as plain buttons so the test drives the page's handler.
vi.mock('./WebsitesDataTable', () => ({
  WebsitesDataTable: ({ includeTeams, onIncludeTeamsChange }: any) => (
    <button type="button" onClick={() => onIncludeTeamsChange(!includeTeams)}>
      toggle
    </button>
  ),
}));

beforeEach(() => {
  mocks.push.mockReset();
  mocks.query = {};
  localStorage.clear();
});

describe('WebsitesPage', () => {
  test('returns to page 1 when the toggle changes on a later page', async () => {
    mocks.query = { page: '2', search: 'blog' };

    const { user } = render(<WebsitesPage />);

    await user.click(screen.getByRole('button', { name: 'toggle' }));

    expect(mocks.push).toHaveBeenCalledWith('/websites?page=1&search=blog');
  });

  test('stays put when already on the first page', async () => {
    mocks.query = { page: '1' };

    const { user } = render(<WebsitesPage />);

    await user.click(screen.getByRole('button', { name: 'toggle' }));

    expect(mocks.push).not.toHaveBeenCalled();
  });

  test('remembers the toggle per browser', async () => {
    const { user } = render(<WebsitesPage />);

    await user.click(screen.getByRole('button', { name: 'toggle' }));
    expect(localStorage.getItem('umami.include-team-websites')).toBe('true');

    await user.click(screen.getByRole('button', { name: 'toggle' }));
    expect(localStorage.getItem('umami.include-team-websites')).toBeNull();
  });
});
