import { describe, expect, test, vi } from 'vitest';
import { TeamContext } from '@/app/(main)/teams/TeamProvider';
import { ROLES } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { TeamSettings } from './TeamSettings';

const mockTeam = {
  id: 'team-1',
  name: 'Umami Software (EU)',
  accessCode: 'team_1234567890abcdef',
  members: [{ userId: 'user-1', role: ROLES.teamOwner }],
} as any;

const mockMembers = {
  data: [
    {
      id: 'member-1',
      role: ROLES.teamOwner,
      user: { id: 'user-1', username: 'admin+eu@umami.is' },
    },
    {
      id: 'member-2',
      role: ROLES.teamMember,
      user: { id: 'user-2', username: 'mike@umami.is' },
    },
  ],
  count: 2,
  page: 1,
  pageSize: 10,
};

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useLoginQuery: () => ({ user: { id: 'user-1', role: ROLES.user, isAdmin: false } }),
    useTeamMembersQuery: () => ({
      data: mockMembers,
      error: null,
      isLoading: false,
      isFetching: false,
    }),
    useUpdateQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
      touch: vi.fn(),
      toast: vi.fn(),
    }),
    useDeleteQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
    }),
  };
});

describe('TeamSettings', () => {
  test('renders section headers, cards with standard footer, outline save disabled until dirty, and members DataTable without view toggle', async () => {
    const { container, user } = render(
      <TeamContext.Provider value={mockTeam}>
        <TeamSettings teamId="team-1" />
      </TeamContext.Provider>,
      { route: '/settings/teams/team-1' },
    );

    for (const heading of ['Details', 'Members', 'Manage']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }

    expect(container.querySelectorAll('[data-slot="card"]')).toHaveLength(2);
    expect(
      container.querySelectorAll('[data-slot="card"] > [data-slot="card-footer"]:last-child'),
    ).toHaveLength(1);

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton.closest('[data-slot="card-footer"]')).not.toBeNull();
    expect(saveButton).toHaveClass('zen-button--variant-outline');
    expect(saveButton).not.toHaveClass('zen-button--variant-default');
    expect(saveButton).toBeDisabled();

    // Editing name enables Save; reverting disables it again.
    const nameInput = screen.getByLabelText('Name');
    await user.type(nameInput, ' updated');
    expect(saveButton).toBeEnabled();

    await user.clear(nameInput);
    await user.type(nameInput, 'Umami Software (EU)');
    expect(saveButton).toBeDisabled();

    // Regenerating access code also enables Save.
    await user.click(screen.getByRole('button', { name: 'Regenerate' }));
    expect(saveButton).toBeEnabled();

    // Members table renders as a DataTable without the card/table view toggle.
    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('data-slot', 'data-table');
    expect(screen.queryByRole('button', { name: /card/i })).not.toBeInTheDocument();
    expect(screen.getByText('mike@umami.is')).toBeInTheDocument();
  });
});
