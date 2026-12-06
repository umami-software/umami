import {
  DataColumn,
  DataTable,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  Icon,
  Row,
  Text,
} from '@umami/react-zen';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { WebsiteDeleteForm } from '@/app/(main)/websites/[websiteId]/settings/WebsiteDeleteForm';
import { DateDistance } from '@/components/common/DateDistance';
import { SortableLabel } from '@/components/common/SortableLabel';
import { TextLink } from '@/components/common/TextLink';
import { useMessages } from '@/components/hooks';
import { Edit, Trash, Users } from '@/components/icons';
import { MenuButton } from '@/components/input/MenuButton';
import { decodePunycodeDomain } from '@/lib/format';

export function AdminWebsitesTable({ data = [], ...props }: { data: any[] }) {
  const { t, labels } = useMessages();
  const router = useRouter();
  const [deleteWebsite, setDeleteWebsite] = useState(null);

  return (
    <>
      <DataTable data={data} {...props}>
        <DataColumn id="name" label={<SortableLabel label={t(labels.name)} sortKey="name" />}>
          {(row: any) => (
            <Text truncate>
              <TextLink href={`/admin/websites/${row.id}`}>{row.name}</TextLink>
            </Text>
          )}
        </DataColumn>
        <DataColumn id="domain" label={<SortableLabel label={t(labels.domain)} sortKey="domain" />}>
          {(row: any) => <Text truncate>{decodePunycodeDomain(row.domain)}</Text>}
        </DataColumn>
        <DataColumn id="owner" label={t(labels.owner)}>
          {(row: any) => {
            if (row?.team) {
              return (
                <Row alignItems="center" gap>
                  <Icon>
                    <Users />
                  </Icon>
                  <Text truncate>
                    <TextLink href={`/admin/teams/${row?.team?.id}`}>{row?.team?.name}</TextLink>
                  </Text>
                </Row>
              );
            }
            return (
              <Text truncate>
                <TextLink href={`/admin/users/${row?.user?.id}`}>{row?.user?.username}</TextLink>
              </Text>
            );
          }}
        </DataColumn>
        <DataColumn
          id="created"
          label={
            <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
          }
          width="180px"
        >
          {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
        </DataColumn>
        <DataColumn id="action" align="end" width="50px">
          {(row: any) => {
            const { id } = row;

            return (
              <MenuButton>
                <DropdownMenuItem
                  onClick={() => router.push(`/admin/websites/${id}`)}
                  data-test="link-button-edit"
                >
                  <Row alignItems="center" gap>
                    <Icon>
                      <Edit />
                    </Icon>
                    <Text>{t(labels.edit)}</Text>
                  </Row>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setDeleteWebsite(id)}
                  data-test="link-button-delete"
                >
                  <Row alignItems="center" gap>
                    <Icon>
                      <Trash />
                    </Icon>
                    <Text>{t(labels.delete)}</Text>
                  </Row>
                </DropdownMenuItem>
              </MenuButton>
            );
          }}
        </DataColumn>
      </DataTable>
      <Dialog open={!!deleteWebsite} onOpenChange={open => !open && setDeleteWebsite(null)}>
        <DialogContent showCloseButton={false} style={{ width: 400 }}>
          <WebsiteDeleteForm websiteId={deleteWebsite} onClose={() => setDeleteWebsite(null)} />
        </DialogContent>
      </Dialog>
    </>
  );
}
