import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { WebsitesDataTable } from './WebsitesDataTable';

const mocks = vi.hoisted(() => ({
  websitesQuery: vi.fn(),
  table: vi.fn(),
  data: [] as any[],
  search: undefined as string | undefined,
}));

vi.mock('@/components/hooks', () => ({
  useLoginQuery: () => ({ user: { id: 'user-1' } }),
  useMessages: () => ({
    t: (value: string) => value,
    labels: { includeTeamWebsites: 'Include team websites' },
    messages: { noWebsitesConfigured: 'You do not have any websites configured.' },
  }),
  useNavigation: () => ({ renderUrl: (path: string) => path }),
  useUserWebsitesQuery: (...args: unknown[]) => {
    mocks.websitesQuery(...args);
    return { data: { data: mocks.data, count: mocks.data.length, search: mocks.search } };
  },
}));

// Render the grid's slots directly so the test covers what this component passes in.
vi.mock('@/components/common/DataGrid', () => ({
  DataGrid: ({ query, renderActions, renderEmpty, children }: any) => (
    <div>
      <div data-test="actions">{renderActions?.()}</div>
      {query.data.data.length ? children(query.data) : renderEmpty()}
    </div>
  ),
}));

vi.mock('./WebsitesTable', () => ({
  WebsitesTable: (props: any) => {
    mocks.table(props);
    return null;
  },
}));

vi.mock('@/index', () => ({ Favicon: () => null }));

beforeEach(() => {
  mocks.websitesQuery.mockReset();
  mocks.table.mockReset();
  mocks.data = [];
  mocks.search = undefined;
});

describe('WebsitesDataTable', () => {
  test('requests team websites and shows the team column when the toggle is on', () => {
    mocks.data = [{ id: 'website-1' }];

    render(<WebsitesDataTable allowIncludeTeams includeTeams onIncludeTeamsChange={vi.fn()} />);

    expect(mocks.websitesQuery).toHaveBeenLastCalledWith(
      { userId: 'user-1', teamId: undefined },
      { includeTeams: 'true' },
    );
    expect(mocks.table.mock.lastCall[0]).toMatchObject({ showTeam: true });
    expect(screen.getByRole('switch', { name: 'Include team websites' })).toBeChecked();
  });

  test('does not request team websites when the toggle is off', () => {
    mocks.data = [{ id: 'website-1' }];

    render(<WebsitesDataTable allowIncludeTeams onIncludeTeamsChange={vi.fn()} />);

    expect(mocks.websitesQuery).toHaveBeenLastCalledWith(
      { userId: 'user-1', teamId: undefined },
      { includeTeams: undefined },
    );
    expect(mocks.table.mock.lastCall[0]).toMatchObject({ showTeam: false });
  });

  test('ignores includeTeams inside a team', () => {
    mocks.data = [{ id: 'website-1' }];

    render(
      <WebsitesDataTable
        teamId="team-1"
        allowIncludeTeams
        includeTeams
        onIncludeTeamsChange={vi.fn()}
      />,
    );

    expect(mocks.websitesQuery).toHaveBeenLastCalledWith(
      { userId: 'user-1', teamId: 'team-1' },
      { includeTeams: undefined },
    );
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  test('offers the toggle in the empty state and turns it on', async () => {
    const onIncludeTeamsChange = vi.fn();

    const { user } = render(
      <WebsitesDataTable allowIncludeTeams onIncludeTeamsChange={onIncludeTeamsChange} />,
    );

    expect(screen.getByText('You do not have any websites configured.')).toBeInTheDocument();

    // The toggle moves out of the toolbar so it only appears once.
    expect(screen.getByTestId('actions')).toBeEmptyDOMElement();

    await user.click(screen.getByRole('switch', { name: 'Include team websites' }));

    expect(onIncludeTeamsChange).toHaveBeenCalledWith(true);
  });

  test('keeps the toggle in the toolbar when a search has no results', () => {
    mocks.search = 'missing';

    render(<WebsitesDataTable allowIncludeTeams onIncludeTeamsChange={vi.fn()} />);

    expect(screen.queryByText('You do not have any websites configured.')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: 'Include team websites' })).toBeInTheDocument();
  });

  test('hides the toggle when there are no teams to include', () => {
    render(<WebsitesDataTable onIncludeTeamsChange={vi.fn()} />);

    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });
});
