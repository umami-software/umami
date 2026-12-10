import {
  Box,
  Button,
  Column,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  Heading,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { useMemo, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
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
import { BoardEntityBadge } from '../BoardEntityBadge';
import { getComponentDefinition } from '../boardComponentRegistry';
import { useBoardEntityAvailability } from '../useBoardEntityAvailability';
import { useBoardEntityBadgeProps } from '../useBoardEntityBadgeProps';
import { BoardComponentRenderer } from './BoardComponentRenderer';
import { BoardComponentSelect } from './BoardComponentSelect';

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
  const { board } = useBoard();
  const { t, labels } = useMessages();
  const { teamId } = useNavigation();
  const boardType = getBoardType(board);
  const { entityType: boardEntityType, entityId: boardEntityId } = getBoardEntity(board);
  const definition = component ? getComponentDefinition(component.type) : undefined;
  const { entityType, entityId } = getResolvedComponentEntity(board, component);
  const entityBadge = useBoardEntityBadgeProps(entityType, entityId, !!component);
  const { isLoading, isUnavailable } = useBoardEntityAvailability(entityType, entityId);
  const renderedComponent = useMemo(() => {
    if (
      !component ||
      (!entityId && definition?.requiresWebsite !== false) ||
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
    <Panel width="100%" height="100%" position="relative" className="group/column">
      {showBadge ? (
        <Row justifyContent={title ? 'space-between' : 'flex-end'} alignItems="center">
          {title && <Heading>{title}</Heading>}
          <BoardEntityBadge {...entityBadge} />
        </Row>
      ) : (
        title && <Heading>{title}</Heading>
      )}
      {description && <Text color="muted">{description}</Text>}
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
      {renderedComponent && (
        <Column width="100%" height="100%" style={{ minHeight: 0 }}>
          <OverlayScrollArea
            orientation="both"
            style={{ width: '100%', flexGrow: 1, minHeight: 0 }}
          >
            <Box width="100%" height="100%">
              {renderedComponent}
            </Box>
          </OverlayScrollArea>
        </Column>
      )}
      {!isLoading && component && entityId && isUnavailable && (
        <Empty message="Selected item is no longer available." />
      )}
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
            teamId={teamId}
            boardType={boardType}
            boardEntityType={boardEntityType}
            boardEntityId={boardEntityId}
            initialConfig={component}
            onSelect={handleSelect}
            onClose={() => setShowSelect(false)}
          />
        </DialogContent>
      </Dialog>
    </Panel>
  );
}
