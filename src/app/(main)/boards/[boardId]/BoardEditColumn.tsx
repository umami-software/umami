import {
  Box,
  Button,
  Column,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { Panel } from '@/components/common/Panel';
import { useBoard, useMessages, useNavigation } from '@/components/hooks';
import { ChevronLeft, ChevronRight, Pencil, Plus, X } from '@/components/icons';
import {
  getBoardEntity,
  getBoardType,
  getResolvedComponentEntity,
  isOpenBoardType,
} from '@/lib/boards';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition } from '../boardComponentRegistry';
import { useBoardEntityAvailability } from '../useBoardEntityAvailability';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';
import { BoardColumnHeader, BoardComponentSurface } from './BoardComponentFrame';
import { BoardComponentRenderer } from './BoardComponentRenderer';
import { BoardComponentSelect } from './BoardComponentSelect';
import { MIN_ROW_HEIGHT } from './boardConstants';

const HOVER_ACTIONS_CLASS =
  'pointer-events-none opacity-0 transition-opacity group-hover/column:pointer-events-auto group-hover/column:opacity-100 focus-within:pointer-events-auto focus-within:opacity-100 pointer-coarse:pointer-events-auto pointer-coarse:opacity-100';

const ACTION_WRAPPER_PROPS = {
  gap: '1',
  padding: '1',
  border: true,
  borderRadius: true,
  backgroundColor: 'muted',
  shadow: 'sm',
} as const;

export function BoardEditColumn({
  id,
  component,
  columnIndex,
  columnCount,
  canEdit,
  onRemove,
  onMoveLeft,
  onMoveRight,
  onSetComponent,
  canRemove = true,
}: {
  id: string;
  component?: BoardComponentConfig;
  columnIndex: number;
  columnCount: number;
  canEdit: boolean;
  onRemove: (id: string) => void;
  onMoveLeft: (id: string) => void;
  onMoveRight: (id: string) => void;
  onSetComponent: (id: string, config: BoardComponentConfig | null) => void;
  canRemove?: boolean;
}) {
  const [showSelect, setShowSelect] = useState(false);
  const { board, entityType: activeEntityType, entityId: activeEntityId } = useBoard();
  const { t, labels } = useMessages();
  const { teamId } = useNavigation();
  const boardType = getBoardType(board);
  const { entityType: boardEntityType, entityId: boardEntityId } = getBoardEntity(
    board,
    activeEntityId,
  );
  const definition = component ? getComponentDefinition(component.type) : undefined;
  const { entityType, entityId } = getResolvedComponentEntity(board, component, activeEntityId);
  const entityBadge = useBoardEntityBadgeProps(entityType, entityId, !!component);
  const { isLoading, isUnavailable } = useBoardEntityAvailability(entityType, entityId);
  const renderedComponent = useMemo(() => {
    if (
      !component ||
      (!entityId && !entityType && definition?.requiresWebsite !== false) ||
      isLoading ||
      isUnavailable
    ) {
      return null;
    }

    return (
      <BoardComponentRenderer config={component} websiteId={entityId} entityType={entityType} />
    );
  }, [component, definition?.requiresWebsite, entityId, entityType, isLoading, isUnavailable]);

  const handleSelect = (config: BoardComponentConfig) => {
    onSetComponent(id, config);
    setShowSelect(false);
  };

  const hasComponent = !!component;
  const showBadge = hasComponent && isOpenBoardType(boardType) && !!entityBadge;
  const moveLeftDisabled = columnIndex === 0;
  const moveRightDisabled = columnIndex === columnCount - 1;
  const title = component?.title;
  const description = component?.description;

  return (
    <Column
      width="100%"
      height="100%"
      flexGrow={1}
      gap="2"
      position="relative"
      className="group/column"
      style={{ minWidth: 0, minHeight: 0 }}
    >
      {canEdit && columnCount > 1 && (
        <Row
          position="absolute"
          top="12px"
          left="12px"
          zIndex={30}
          {...ACTION_WRAPPER_PROPS}
          className={HOVER_ACTIONS_CLASS}
        >
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Move column left"
                  onClick={() => onMoveLeft(id)}
                  disabled={moveLeftDisabled}
                  style={moveLeftDisabled ? { pointerEvents: 'none' } : undefined}
                />
              }
            >
              <Icon size="sm" color={moveLeftDisabled ? 'muted' : undefined}>
                <ChevronLeft />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>Move column left</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Move column right"
                  onClick={() => onMoveRight(id)}
                  disabled={moveRightDisabled}
                  style={moveRightDisabled ? { pointerEvents: 'none' } : undefined}
                />
              }
            >
              <Icon size="sm" color={moveRightDisabled ? 'muted' : undefined}>
                <ChevronRight />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>Move column right</TooltipContent>
          </Tooltip>
        </Row>
      )}
      {canEdit && canRemove && (
        <Row
          position="absolute"
          top="12px"
          right="12px"
          zIndex={30}
          {...ACTION_WRAPPER_PROPS}
          className={HOVER_ACTIONS_CLASS}
        >
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  aria-label="Remove column"
                  onClick={() => onRemove(id)}
                />
              }
            >
              <Icon size="sm">
                <X />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>Remove column</TooltipContent>
          </Tooltip>
        </Row>
      )}
      {hasComponent && (
        <BoardColumnHeader
          title={title}
          description={description}
          entityBadge={showBadge ? entityBadge : null}
        />
      )}
      <Column
        width="100%"
        height="100%"
        flexGrow={1}
        position="relative"
        minHeight={hasComponent ? '96px' : `${MIN_ROW_HEIGHT}px`}
        style={{ minWidth: 0 }}
      >
        {canEdit && !hasComponent && (
          <Box
            position="absolute"
            top="50%"
            left="50%"
            zIndex={20}
            style={{ transform: 'translate(-50%, -50%)' }}
          >
            <Row {...ACTION_WRAPPER_PROPS}>
              <Button variant="outline" size="sm" onClick={() => setShowSelect(true)}>
                <Icon size="sm">
                  <Plus />
                </Icon>
                <Text size="sm">{t(labels.selectComponent)}</Text>
              </Button>
            </Row>
          </Box>
        )}
        {canEdit && hasComponent && (
          <Box
            position="absolute"
            top="50%"
            left="50%"
            zIndex={30}
            style={{ transform: 'translate(-50%, -50%)' }}
            className={HOVER_ACTIONS_CLASS}
          >
            <Row {...ACTION_WRAPPER_PROPS}>
              <Tooltip>
                <TooltipTrigger
                  delay={0}
                  render={
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label={t(labels.edit)}
                      onClick={() => setShowSelect(true)}
                    />
                  }
                >
                  <Icon size="sm">
                    <Pencil />
                  </Icon>
                </TooltipTrigger>
                <TooltipContent>{t(labels.edit)}</TooltipContent>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  delay={0}
                  render={
                    <Button
                      variant="outline"
                      size="icon-sm"
                      aria-label="Remove component"
                      onClick={() => onSetComponent(id, null)}
                    />
                  }
                >
                  <Icon size="sm">
                    <X />
                  </Icon>
                </TooltipTrigger>
                <TooltipContent>Remove component</TooltipContent>
              </Tooltip>
            </Row>
          </Box>
        )}
        {!hasComponent ? (
          <Panel width="100%" height="100%" flexGrow={1} minHeight={`${MIN_ROW_HEIGHT}px`} />
        ) : renderedComponent ? (
          !entityId && definition?.requiresWebsite !== false ? (
            <Panel width="100%" flexGrow={1} justifyContent="center">
              {renderedComponent}
            </Panel>
          ) : (
            <BoardComponentSurface type={component.type}>{renderedComponent}</BoardComponentSurface>
          )
        ) : !isLoading && component && entityId && isUnavailable ? (
          <Panel width="100%" flexGrow={1} justifyContent="center">
            <Empty message="Selected item is no longer available." />
          </Panel>
        ) : (
          <Panel width="100%" flexGrow={1} />
        )}
      </Column>
      <Dialog open={showSelect} onOpenChange={setShowSelect}>
        <DialogContent
          showCloseButton={false}
          style={{
            width: '1320px',
            maxWidth: 'calc(100vw - 32px)',
            maxHeight: 'calc(100dvh - 32px)',
          }}
        >
          <DialogHeader>
            <DialogTitle>
              {hasComponent
                ? `${t(labels.edit)}${definition?.name ? ` · ${definition.name}` : ''}`
                : t(labels.selectComponent)}
            </DialogTitle>
          </DialogHeader>
          <BoardComponentSelect
            teamId={board?.teamId ?? teamId}
            boardType={boardType}
            boardEntityType={activeEntityType || boardEntityType}
            boardEntityId={activeEntityId || boardEntityId}
            initialConfig={component}
            onSelect={handleSelect}
            onClose={() => setShowSelect(false)}
          />
        </DialogContent>
      </Dialog>
    </Column>
  );
}
