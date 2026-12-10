import { Button, LoadingButton, Row } from '@umami/react-zen';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { getBoardEntity } from '@/lib/boards';
import { BoardEntityBadge } from '../BoardEntityBadge';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';

export function BoardDesignHeader() {
  const { board, saveBoard, isPending } = useBoard();
  const { t, labels } = useMessages();
  const { router, renderUrl } = useNavigation();
  const title = board?.name || t(labels.untitled);
  const { entityType, entityId } = getBoardEntity(board);
  const entityBadge = useBoardEntityBadgeProps(entityType, entityId);

  const handleSave = async () => {
    await saveBoard();
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`));
    }
  };

  const handleCancel = () => {
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`));
    } else {
      router.push(renderUrl('/boards'));
    }
  };

  return (
    <PageHeader title={title}>
      <Row alignItems="center" gap="3">
        {entityBadge && <BoardEntityBadge {...entityBadge} />}
        <Button variant="ghost" onClick={handleCancel}>
          {t(labels.cancel)}
        </Button>
        <LoadingButton onClick={handleSave} loading={isPending}>
          {t(labels.save)}
        </LoadingButton>
      </Row>
    </PageHeader>
  );
}
