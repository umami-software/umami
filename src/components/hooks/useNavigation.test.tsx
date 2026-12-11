import { expect, test } from 'vitest';
import { render, screen } from '@/test/render';
import { useNavigation } from './useNavigation';

function NavigationProbe() {
  const { teamId, renderUrl } = useNavigation();
  return (
    <div>
      <span data-test="team-id">{teamId ?? 'none'}</span>
      <span data-test="settings-teams">{renderUrl('/settings/teams', false)}</span>
    </div>
  );
}

test('extracts teamId only from a leading /teams/:id workspace prefix', () => {
  const workspaceTeamId = '11111111-1111-1111-1111-111111111111';
  const detailTeamId = '22222222-2222-2222-2222-222222222222';

  const { unmount } = render(<NavigationProbe />, {
    route: `/settings/teams/${detailTeamId}`,
  });
  expect(screen.getByTestId('team-id')).toHaveTextContent('none');
  expect(screen.getByTestId('settings-teams')).toHaveTextContent('/settings/teams');
  unmount();

  const { unmount: unmountAdmin } = render(<NavigationProbe />, {
    route: `/admin/teams/${detailTeamId}`,
  });
  expect(screen.getByTestId('team-id')).toHaveTextContent('none');
  unmountAdmin();

  render(<NavigationProbe />, {
    route: `/teams/${workspaceTeamId}/settings/teams/${detailTeamId}`,
  });
  expect(screen.getByTestId('team-id')).toHaveTextContent(workspaceTeamId);
  expect(screen.getByTestId('settings-teams')).toHaveTextContent(
    `/teams/${workspaceTeamId}/settings/teams`,
  );
});
