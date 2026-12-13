import {
  Button,
  DataColumn,
  DataTable,
  Dialog,
  DialogContent,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { useState } from 'react';
import { DateDistance } from '@/components/common/DateDistance';
import { LinkButton } from '@/components/common/LinkButton';
import { SortableLabel } from '@/components/common/SortableLabel';
import { TextLink } from '@/components/common/TextLink';
import { useMessages } from '@/components/hooks';
import { Edit, Trash } from '@/components/icons';
import { ROLES } from '@/lib/constants';
import { TeamDeleteForm } from '../../teams/[teamId]/TeamDeleteForm';

export function AdminTeamsTable({
  data = [],
  showActions = true,
  ...props
}: {
  data: any[];
  showActions?: boolean;
}) {
  const { t, labels } = useMessages();
  const [deleteTeam, setDeleteTeam] = useState(null);

  return (
    <>
      <DataTable data={data} {...props}>
        <DataColumn
          id="name"
          label={<SortableLabel label={t(labels.name)} sortKey="name" />}
          width="1fr"
        >
          {(row: any) => <TextLink href={`/admin/teams/${row.id}`}>{row.name}</TextLink>}
        </DataColumn>
        <DataColumn id="websites" label={t(labels.members)} width="140px">
          {(row: any) => row?._count?.members}
        </DataColumn>
        <DataColumn id="members" label={t(labels.websites)} width="140px">
          {(row: any) => row?._count?.websites}
        </DataColumn>
        <DataColumn id="owner" label={t(labels.owner)}>
          {(row: any) => {
            const owner = row?.members?.find(({ role }) => role === ROLES.teamOwner)?.user;

            return (
              <Text title={owner?.username} truncate>
                {owner && <TextLink href={`/admin/users/${owner.id}`}>{owner.username}</TextLink>}
              </Text>
            );
          }}
        </DataColumn>
        <DataColumn
          id="created"
          label={
            <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
          }
          width="160px"
        >
          {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
        </DataColumn>
        {showActions && (
          <DataColumn id="action" align="end" width="96px">
            {(row: any) => {
              const { id } = row;

              return (
                <Row justifyContent="flex-end">
                  <LinkButton
                    href={`/admin/teams/${id}`}
                    variant="ghost"
                    aria-label={t(labels.edit)}
                    tooltip={t(labels.edit)}
                    data-test="link-button-edit"
                  >
                    <Icon>
                      <Edit />
                    </Icon>
                  </LinkButton>
                  <Tooltip>
                    <TooltipTrigger
                      delay={0}
                      render={
                        <Button
                          variant="ghost"
                          aria-label={t(labels.delete)}
                          data-test="link-button-delete"
                          onClick={() => setDeleteTeam(id)}
                        />
                      }
                    >
                      <Icon>
                        <Trash />
                      </Icon>
                    </TooltipTrigger>
                    <TooltipContent>{t(labels.delete)}</TooltipContent>
                  </Tooltip>
                </Row>
              );
            }}
          </DataColumn>
        )}
      </DataTable>
      <Dialog open={!!deleteTeam} onOpenChange={open => !open && setDeleteTeam(null)}>
        <DialogContent showCloseButton={false} style={{ width: 400 }}>
          <TeamDeleteForm teamId={deleteTeam} onClose={() => setDeleteTeam(null)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
