import type { ReactNode } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useTeamMembersQuery } from '@/components/hooks';
import { TeamMembersTable } from './TeamMembersTable';

export function TeamMembersDataTable({
  teamId,
  allowEdit = false,
  renderActions,
}: {
  teamId: string;
  allowEdit?: boolean;
  renderActions?: () => ReactNode;
}) {
  const queryResult = useTeamMembersQuery(teamId);

  return (
    <DataGrid query={queryResult} allowSearch allowCardView={false} renderActions={renderActions}>
      {({ data }) => <TeamMembersTable data={data} teamId={teamId} allowEdit={allowEdit} />}
    </DataGrid>
  );
}
