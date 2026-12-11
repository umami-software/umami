import { Row } from '@umami/react-zen';
import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import { useBoard, useMessages, useNavigation, useShare } from '@/components/hooks';
import { Edit, LayoutDashboard } from '@/components/icons';
import { getBoardEntity, getBoardEntityParamKey } from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import { BoardCloneButton } from '../BoardCloneButton';
import { BoardEntityBadge } from '../BoardEntityBadge';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';

export function BoardViewHeader({
  showActions = true,
  showEntityBadge = true,
}: {
  showActions?: boolean;
  showEntityBadge?: boolean;
}) {
  const { board, entityId: activeEntityId } = useBoard();
  const { renderUrl } = useNavigation();
  const { t, labels } = useMessages();
  const share = useShare();
  const isBoardShare = share?.shareType === ENTITY_TYPE.board;
  const { entityType, entityId } = getBoardEntity(board, activeEntityId);
  const entityBadge = useBoardEntityBadgeProps(
    entityType,
    entityId,
    showEntityBadge && isBoardShare,
  );
  const paramKey = getBoardEntityParamKey(entityType);
  const entityParam = paramKey && entityId ? { [paramKey]: entityId } : false;

  return (
    <PageHeader title={board?.name} description={board?.description}>
      <Row alignItems="center" gap>
        {showEntityBadge && isBoardShare && entityBadge && <BoardEntityBadge {...entityBadge} />}
        {showActions && board?.id && (
          <>
            <BoardCloneButton boardId={board.id} showLabel variant="ghost" />
            <LinkButton href={renderUrl(`/boards/${board.id}/edit`, false)}>
              <IconLabel icon={<Edit />}>{t(labels.edit)}</IconLabel>
            </LinkButton>
            <LinkButton
              href={renderUrl(`/boards/${board.id}/design`, entityParam)}
              variant="default"
            >
              <IconLabel icon={<LayoutDashboard />}>{t(labels.design)}</IconLabel>
            </LinkButton>
          </>
        )}
      </Row>
    </PageHeader>
  );
}
