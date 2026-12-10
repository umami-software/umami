import { Column, Row } from '@umami/react-zen';
import { SECTION_GAP } from '@/components/common/GridRow';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import type { BoardColumn } from '@/lib/types';
import { BoardViewColumn } from './BoardViewColumn';
import { MIN_COLUMN_WIDTH } from './boardConstants';

export function BoardViewRow({
  columns,
  showEntityBadges = true,
}: {
  columns: BoardColumn[];
  showEntityBadges?: boolean;
}) {
  return (
    <OverlayScrollArea orientation="horizontal" style={{ width: '100%' }}>
      <Row gap={SECTION_GAP} width="100%">
        {columns.map(column => (
          <Column
            key={column.id}
            flexGrow={column.size ?? 1}
            flexShrink={1}
            flexBasis="0%"
            minWidth={`${MIN_COLUMN_WIDTH}px`}
          >
            <BoardViewColumn component={column.component} showEntityBadge={showEntityBadges} />
          </Column>
        ))}
      </Row>
    </OverlayScrollArea>
  );
}
