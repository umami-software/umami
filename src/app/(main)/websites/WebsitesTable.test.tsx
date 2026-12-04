import { describe, expect, test, vi } from 'vitest';
import { ROLES } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { WebsitesTable } from './WebsitesTable';

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: {
      name: 'Name',
      domain: 'Domain',
      team: 'Team',
      visitors: 'Visitors',
      created: 'Created',
    },
  }),
  useLocale: () => ({ dir: 'ltr' }),
  useNavigation: () => ({ renderUrl: (path: string) => path }),
  useWebsiteListChartsQuery: () => ({ data: undefined, isLoading: false }),
}));

vi.mock('@/components/common/DateDistance', () => ({
  DateDistance: () => null,
}));

vi.mock('@/components/common/SortableLabel', () => ({
  SortableLabel: ({ label }: { label: string }) => label,
}));

vi.mock('./WebsiteSparkline', () => ({
  WebsiteSparkline: () => null,
}));

function createWebsite(id: string, team?: { id: string; name: string; role: string }) {
  return {
    id,
    name: `Website ${id}`,
    domain: `${id}.example.com`,
    createdAt: '2026-01-01T00:00:00.000Z',
    teamId: team?.id ?? null,
    team: team
      ? { id: team.id, name: team.name, members: [{ userId: 'user-1', role: team.role }] }
      : null,
  };
}

const data = [
  createWebsite('personal'),
  createWebsite('managed', { id: 'team-1', name: 'Marketing', role: ROLES.teamManager }),
  createWebsite('viewed', { id: 'team-2', name: 'Clients', role: ROLES.teamViewOnly }),
];

function renderLink(row: any) {
  return row.name;
}

function editLinks() {
  return screen
    .queryAllByTestId('link-button-edit')
    .map(link => link.closest('a')?.getAttribute('href') ?? link.getAttribute('href'));
}

describe('WebsitesTable', () => {
  test('shows the team column with links to each team when showTeam is set', () => {
    render(<WebsitesTable data={data} showTeam renderLink={renderLink} />);

    expect(screen.getByText('Team')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Marketing' })).toHaveAttribute(
      'href',
      '/teams/team-1/websites',
    );
    expect(screen.getByRole('link', { name: 'Clients' })).toHaveAttribute(
      'href',
      '/teams/team-2/websites',
    );
  });

  test('hides the team column by default', () => {
    render(<WebsitesTable data={data} renderLink={renderLink} />);

    expect(screen.queryByText('Team')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Marketing' })).not.toBeInTheDocument();
  });

  test('links team websites to team settings and hides edit for view-only team roles', () => {
    render(<WebsitesTable data={data} showActions showTeam renderLink={renderLink} />);

    expect(editLinks()).toEqual([
      '/websites/personal/settings',
      '/teams/team-1/websites/managed/settings',
    ]);
  });
});
