import { Box } from '@umami/react-zen';
import { LinkControls } from '@/app/(main)/links/[linkId]/LinkControls';
import { PixelControls } from '@/app/(main)/pixels/[pixelId]/PixelControls';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { useBoard, useNavigation, useShare } from '@/components/hooks';
import { BOARD_ENTITY_TYPES, getBoardEntity, getFirstBoardComponentEntity } from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import { BoardEntitySelect } from '../BoardEntitySelect';

export function BoardControls() {
  const { board, entityType: activeEntityType, entityId: activeEntityId, setEntityId } = useBoard();
  const { teamId } = useNavigation();
  const share = useShare();
  const isBoardShare = share?.shareType === ENTITY_TYPE.board;
  const boardEntity = getBoardEntity(board, activeEntityId);
  const scopedEntityType = activeEntityType || boardEntity.entityType;
  const fallbackEntity = getFirstBoardComponentEntity(board);
  const entityType = scopedEntityType || fallbackEntity.entityType;
  const entityId = scopedEntityType ? boardEntity.entityId : fallbackEntity.entityId;
  const showEntitySelect = !!scopedEntityType && !isBoardShare;

  if (!entityId && !showEntitySelect) {
    return null;
  }

  const selector = showEntitySelect ? (
    <BoardEntitySelect
      entityType={scopedEntityType}
      entityId={entityId}
      teamId={board?.teamId ?? teamId}
      onChange={setEntityId}
    />
  ) : null;

  return (
    <Box marginBottom="4">
      {entityType === BOARD_ENTITY_TYPES.pixel ? (
        <PixelControls pixelId={entityId}>{selector}</PixelControls>
      ) : entityType === BOARD_ENTITY_TYPES.link ? (
        <LinkControls linkId={entityId}>{selector}</LinkControls>
      ) : (
        <WebsiteControls websiteId={entityId}>{selector}</WebsiteControls>
      )}
    </Box>
  );
}
