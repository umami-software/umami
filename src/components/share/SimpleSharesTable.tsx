import { type DataTableProps, Row } from '@umami/react-zen';
import { ShareDeleteButton } from '@/app/(main)/websites/[websiteId]/settings/ShareDeleteButton';
import { SharedSharesTable, type ShareRow } from './SharedSharesTable';
import { SimpleShareEditButton } from './SimpleShareEditButton';

export function SimpleSharesTable({
  data = [],
  ...props
}: { data?: ShareRow[] } & Omit<DataTableProps<ShareRow>, 'data' | 'children'>) {
  return (
    <SharedSharesTable
      {...props}
      data={data}
      renderActions={({ id, slug }) => (
        <Row>
          <SimpleShareEditButton shareId={id} />
          <ShareDeleteButton shareId={id} slug={slug} />
        </Row>
      )}
    />
  );
}
