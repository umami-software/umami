import { Column } from '@umami/react-zen';
import { Empty } from '@/components/common/Empty';
import { Panel } from '@/components/common/Panel';
import { useBoard, useNavigation, useShare } from '@/components/hooks';
import { getBoardType, getResolvedComponentEntity, isOpenBoardType } from '@/lib/boards';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition } from '../boardComponentRegistry';
import { useBoardEntityAvailability } from '../useBoardEntityAvailability';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';
import { BoardColumnHeader, BoardComponentSurface } from './BoardComponentFrame';
import { BoardComponentRenderer } from './BoardComponentRenderer';

export function BoardViewColumn({
  component,
  showEntityBadge = true,
}: {
  component?: BoardComponentConfig;
  showEntityBadge?: boolean;
}) {
  const { board, entityId: activeEntityId } = useBoard();
  const { renderUrl } = useNavigation();
  const share = useShare();
  const boardType = getBoardType(board);
  const definition = component ? getComponentDefinition(component.type) : undefined;
  const { entityType, entityId } = getResolvedComponentEntity(board, component, activeEntityId);
  const entityBadge = useBoardEntityBadgeProps(entityType, entityId, showEntityBadge);
  const { isLoading, isUnavailable } = useBoardEntityAvailability(entityType, entityId);

  if (!component || (!entityId && !entityType && definition?.requiresWebsite !== false)) {
    return null;
  }

  const title = component.title;
  const description = component.description;
  const showBadge = showEntityBadge && isOpenBoardType(boardType) && !!entityBadge;
  // Segments and cohorts belong to one website, so they can't follow the link to another.
  const entityHref =
    showBadge && !share && !isUnavailable && entityId
      ? renderUrl(`/${entityBadge.type}s/${entityId}`, { segment: undefined, cohort: undefined })
      : undefined;

  return (
    <Column gap="2" width="100%" height="100%" flexGrow={1} style={{ minWidth: 0, minHeight: 0 }}>
      <BoardColumnHeader
        title={title}
        description={description}
        entityBadge={showBadge ? entityBadge : null}
        entityHref={entityHref}
      />
      {!isLoading &&
        (isUnavailable ? (
          <Panel width="100%" flexGrow={1} justifyContent="center">
            <Empty message="Selected item is no longer available." />
          </Panel>
        ) : !entityId && definition?.requiresWebsite !== false ? (
          <Panel width="100%" flexGrow={1} justifyContent="center">
            <BoardComponentRenderer
              config={component}
              websiteId={entityId}
              entityType={entityType}
            />
          </Panel>
        ) : (
          <BoardComponentSurface type={component.type}>
            <BoardComponentRenderer
              config={component}
              websiteId={entityId}
              entityType={entityType}
            />
          </BoardComponentSurface>
        ))}
    </Column>
  );
}
