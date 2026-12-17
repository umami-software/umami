import { Button, LoadingButton, Row } from '@umami/react-zen';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { getBoardEntity, getBoardEntityParamKey } from '@/lib/boards';

export function BoardDesignHeader() {
  const { board, entityId: activeEntityId, saveBoard, isPending } = useBoard();
  const { t, labels } = useMessages();
  const { router, renderUrl } = useNavigation();
  const title = board?.name || t(labels.untitled);
  const { entityType, entityId } = getBoardEntity(board, activeEntityId);
  const paramKey = getBoardEntityParamKey(entityType);
  const entityParam = paramKey && entityId ? { [paramKey]: entityId } : false;

  const handleSave = async () => {
    await saveBoard();
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`, entityParam));
    }
  };

  const handleCancel = () => {
    if (board.id) {
      router.push(renderUrl(`/boards/${board.id}`, entityParam));
    } else {
      router.push(renderUrl('/boards', false));
    }
  };

  return (
    <PageHeader title={title}>
      <Row alignItems="center" gap="3">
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
