import { type DataTableProps, Row } from '@umami/react-zen';
import { ShareDeleteButton } from '@/app/(main)/websites/[websiteId]/settings/ShareDeleteButton';
import { SharedSharesTable } from './SharedSharesTable';
import { SimpleShareEditButton } from './SimpleShareEditButton';

export function SimpleSharesTable(props: DataTableProps & { teamId?: string | null }) {
  return (
    <SharedSharesTable
      data={props.data as any[]}
      teamId={props.teamId}
      renderActions={({ id, slug }) => (
        <Row>
          <SimpleShareEditButton shareId={id} teamId={props.teamId} />
          <ShareDeleteButton shareId={id} slug={slug} />
        </Row>
      )}
    />
  );
}
