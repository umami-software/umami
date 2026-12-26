import { type DataTableProps, Row } from '@umami/react-zen';
import { ShareDeleteButton } from '@/app/(main)/websites/[websiteId]/settings/ShareDeleteButton';
import { SharedSharesTable, type ShareRow } from '@/components/share/SharedSharesTable';
import { SimpleShareEditButton } from '@/components/share/SimpleShareEditButton';
import type { BoardEntityType } from '@/lib/boards';

export function BoardSharesTable({
  data = [],
  entityType,
  teamId,
  ...props
}: {
  data?: ShareRow[];
  entityType?: BoardEntityType;
  teamId?: string;
} & Omit<DataTableProps<ShareRow>, 'data' | 'children'>) {
  return (
    <SharedSharesTable
      {...props}
      data={data}
      renderActions={({ id, slug }) => (
        <Row>
          <SimpleShareEditButton shareId={id} entityType={entityType} teamId={teamId} />
          <ShareDeleteButton shareId={id} slug={slug} />
        </Row>
      )}
    />
  );
}
