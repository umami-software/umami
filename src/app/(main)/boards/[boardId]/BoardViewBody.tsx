import { Column } from '@umami/react-zen';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useBoard } from '@/components/hooks';
import { BoardViewRow } from './BoardViewRow';

export function BoardViewBody({ showEntityBadges = true }: { showEntityBadges?: boolean }) {
  const { board } = useBoard();
  const rows = board?.parameters?.rows ?? [];

  return (
    <Column gap={SECTION_GAP}>
      {rows.map(row => (
        <BoardViewRow key={row.id} columns={row.columns} showEntityBadges={showEntityBadges} />
      ))}
    </Column>
  );
}
