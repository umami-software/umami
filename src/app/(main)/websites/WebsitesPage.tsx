'use client';
import { Column } from '@umami/react-zen';
import { useState } from 'react';
import { PageBody } from '@/components/common/PageBody';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import {
  useLoginQuery,
  useMessages,
  useNavigation,
  useTeamMembersQuery,
  useUserTeamsQuery,
} from '@/components/hooks';
import { INCLUDE_TEAM_WEBSITES_CONFIG, ROLES } from '@/lib/constants';
import { getItem, removeItem, setItem } from '@/lib/storage';
import { WebsiteAddButton } from './WebsiteAddButton';
import { WebsitesDataTable } from './WebsitesDataTable';

export function WebsitesPage() {
  const { user } = useLoginQuery();
  const { teamId } = useNavigation();
  const { t, labels } = useMessages();
  const { data } = useTeamMembersQuery(teamId);
  const { data: teams } = useUserTeamsQuery(teamId ? undefined : user?.id);
  const [includeTeams, setIncludeTeams] = useState<boolean>(
    () => getItem(INCLUDE_TEAM_WEBSITES_CONFIG) === true,
  );

  const showActions =
    (teamId &&
      data?.data.filter(team => team.userId === user.id && team.role !== ROLES.teamViewOnly)
        .length > 0) ||
    (!teamId && user.role !== ROLES.viewOnly);

  // The toggle only applies to the personal view, and only when there are teams to include.
  const allowIncludeTeams = !teamId && teams?.count > 0;

  const handleIncludeTeamsChange = (value: boolean) => {
    if (value) {
      setItem(INCLUDE_TEAM_WEBSITES_CONFIG, true);
    } else {
      removeItem(INCLUDE_TEAM_WEBSITES_CONFIG);
    }

    setIncludeTeams(value);
  };

  return (
    <PageBody>
      <Column gap="6" margin="2">
        <PageHeader title={t(labels.websites)}>
          {showActions && user.role !== ROLES.viewOnly && <WebsiteAddButton teamId={teamId} />}
        </PageHeader>
        <Panel>
          <WebsitesDataTable
            teamId={teamId}
            showActions={showActions}
            allowIncludeTeams={allowIncludeTeams}
            includeTeams={includeTeams}
            onIncludeTeamsChange={handleIncludeTeamsChange}
          />
        </Panel>
      </Column>
    </PageBody>
  );
}
