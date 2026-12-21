import { Column, Heading } from '@umami/react-zen';
import { TeamLeaveButton } from '@/app/(main)/teams/TeamLeaveButton';
import { SECTION_GAP } from '@/components/common/GridRow';
import { PageHeader } from '@/components/common/PageHeader';
import { useLoginQuery, useMessages, useNavigation, useTeam } from '@/components/hooks';
import { Users } from '@/components/icons';
import { ROLES } from '@/lib/constants';
import { TeamsMemberAddButton } from '../TeamsMemberAddButton';
import { TeamEditForm } from './TeamEditForm';
import { TeamManage } from './TeamManage';
import { TeamMembersDataTable } from './TeamMembersDataTable';
import { TeamTwoFactorSettings } from './TeamTwoFactorSettings';

export function TeamSettings({ teamId }: { teamId: string }) {
  const team: any = useTeam();
  const { user } = useLoginQuery();
  const { pathname } = useNavigation();
  const { t, labels } = useMessages();

  const isAdmin = pathname.includes('/admin');

  const isTeamOwner =
    !!team?.members?.find(({ userId, role }) => role === ROLES.teamOwner && userId === user.id) &&
    user.role !== ROLES.viewOnly;

  const canEdit =
    user.isAdmin ||
    (!!team?.members?.find(
      ({ userId, role }) =>
        (role === ROLES.teamOwner || role === ROLES.teamManager) && userId === user.id,
    ) &&
      user.role !== ROLES.viewOnly);

  return (
    <Column gap={isAdmin ? SECTION_GAP : undefined}>
      <PageHeader title={team?.name} icon={<Users />}>
        {!isTeamOwner && !isAdmin && <TeamLeaveButton teamId={team.id} teamName={team.name} />}
      </PageHeader>
      <Column gap={SECTION_GAP}>
        <Column gap="2">
          <Heading size="base">{t(labels.details)}</Heading>
          <TeamEditForm teamId={teamId} allowEdit={canEdit} showAccessCode={canEdit} />
        </Column>
        <Column gap="2">
          <Heading size="base">{t(labels.members)}</Heading>
          <TeamMembersDataTable
            teamId={teamId}
            allowEdit={canEdit}
            renderActions={isAdmin ? () => <TeamsMemberAddButton teamId={teamId} /> : undefined}
          />
        </Column>
        {isAdmin && (
          <Column gap="2">
            <Heading size="base">{t(labels.twoFactorAuth)}</Heading>
            <TeamTwoFactorSettings teamId={teamId} />
          </Column>
        )}
        {isTeamOwner && (
          <Column gap="2">
            <Heading size="base">{t(labels.manage)}</Heading>
            <TeamManage teamId={teamId} />
          </Column>
        )}
      </Column>
    </Column>
  );
}
