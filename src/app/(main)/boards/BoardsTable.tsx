import { DataColumn, DataTable, type DataTableProps, Row } from '@umami/react-zen';
import { DateDistance } from '@/components/common/DateDistance';
import { SortableLabel } from '@/components/common/SortableLabel';
import { TextLink } from '@/components/common/TextLink';
import { useMessages, useNavigation } from '@/components/hooks';
import { BOARD_TYPES, normalizeBoardType } from '@/lib/boards';
import { BoardDeleteButton } from './BoardDeleteButton';
import { BoardDesignButton } from './BoardDesignButton';
import { BoardEditButton } from './BoardEditButton';

export function BoardsTable(props: DataTableProps) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  const renderDataSource = (type?: string) => {
    const normalized = normalizeBoardType(type);

    if (normalized === BOARD_TYPES.mixed) {
      return t(labels.multipleSources);
    }

    if (normalized === BOARD_TYPES.website) {
      return t(labels.website);
    }

    if (normalized === BOARD_TYPES.pixel) {
      return t(labels.pixel);
    }

    if (normalized === BOARD_TYPES.link) {
      return t(labels.link);
    }

    return type ? type.charAt(0).toUpperCase() + type.slice(1) : '';
  };

  return (
    <DataTable {...props}>
      <DataColumn id="name" label={<SortableLabel label={t(labels.name)} sortKey="name" />}>
        {({ id, name }: any) => {
          return <TextLink href={renderUrl(`/boards/${id}`)}>{name}</TextLink>;
        }}
      </DataColumn>
      <DataColumn
        id="description"
        label={<SortableLabel label={t(labels.description)} sortKey="description" />}
      />
      <DataColumn id="type" label={<SortableLabel label={t(labels.dataSource)} sortKey="type" />}>
        {({ type }: any) => renderDataSource(type)}
      </DataColumn>
      <DataColumn
        id="created"
        label={
          <SortableLabel label={t(labels.created)} sortKey="createdAt" defaultDirection="desc" />
        }
        width="200px"
      >
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
      <DataColumn id="action" align="end" width="100px">
        {({ id, name }: any) => {
          return (
            <Row>
              <BoardDesignButton boardId={id} />
              <BoardEditButton boardId={id} />
              <BoardDeleteButton boardId={id} name={name} />
            </Row>
          );
        }}
      </DataColumn>
    </DataTable>
  );
}
