import {
  Box,
  Button,
  Column,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { produce } from 'immer';
import { Fragment } from 'react';
import {
  Group,
  type GroupImperativeHandle,
  Panel as ResizablePanel,
  Separator,
} from 'react-resizable-panels';
import { v4 as uuid } from 'uuid';
import { useBoard } from '@/components/hooks';
import { ChevronDown, ChevronUp, GripVertical, Plus, X } from '@/components/icons';
import type { BoardColumn as BoardColumnType, BoardComponentConfig } from '@/lib/types';
import { BoardEditColumn } from './BoardEditColumn';
import { MAX_COLUMNS, MIN_COLUMN_WIDTH, RESIZER_SIZE } from './boardConstants';

export function BoardEditRow({
  rowId,
  rowIndex,
  rowCount,
  columns,
  canEdit,
  onRemove,
  onMoveUp,
  onMoveDown,
  onRegisterRef,
}: {
  rowId: string;
  rowIndex: number;
  rowCount: number;
  columns: BoardColumnType[];
  canEdit: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onRegisterRef: (rowId: string, ref: GroupImperativeHandle | null) => void;
}) {
  const { board, updateBoard } = useBoard();
  const moveUpDisabled = rowIndex === 0;
  const addColumnDisabled = columns.length >= MAX_COLUMNS;
  const moveDownDisabled = rowIndex === rowCount - 1;
  const removeRowDisabled = rowCount <= 1;

  const handleGroupRef = (ref: GroupImperativeHandle | null) => {
    onRegisterRef(rowId, ref);
  };

  const handleAddColumn = () => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const index = draft.rows.findIndex(row => row.id === rowId);
        if (index === -1) return;

        draft.rows[index].columns.push({ id: uuid(), component: null });
      }),
    });
  };

  const handleRemoveColumn = (columnId: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (row) {
          row.columns = row.columns.filter(col => col.id !== columnId);
        }
      }),
    });
  };

  const handleMoveColumnLeft = (columnId: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (!row) return;

        const index = row.columns.findIndex(col => col.id === columnId);
        if (index > 0) {
          const temp = row.columns[index - 1];
          row.columns[index - 1] = row.columns[index];
          row.columns[index] = temp;
        }
      }),
    });
  };

  const handleMoveColumnRight = (columnId: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (!row) return;

        const index = row.columns.findIndex(col => col.id === columnId);
        if (index !== -1 && index < row.columns.length - 1) {
          const temp = row.columns[index + 1];
          row.columns[index + 1] = row.columns[index];
          row.columns[index] = temp;
        }
      }),
    });
  };

  const handleSetComponent = (columnId: string, config: BoardComponentConfig | null) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (row) {
          const col = row.columns.find(col => col.id === columnId);
          if (col) {
            col.component = config;
          }
        }
      }),
    });
  };

  return (
    <Column gap="3">
      {canEdit && (
        <Row alignItems="center" justifyContent="space-between" gap="2">
          <Row alignItems="center" gap="1">
            <Tooltip>
              <TooltipTrigger
                delay={0}
                render={
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-label="Move row up"
                    onClick={() => onMoveUp(rowId)}
                    disabled={moveUpDisabled}
                    style={moveUpDisabled ? { pointerEvents: 'none' } : undefined}
                  />
                }
              >
                <Icon size="sm" color={moveUpDisabled ? 'muted' : undefined}>
                  <ChevronUp />
                </Icon>
              </TooltipTrigger>
              <TooltipContent>Move row up</TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger
                delay={0}
                render={
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-label="Move row down"
                    onClick={() => onMoveDown(rowId)}
                    disabled={moveDownDisabled}
                    style={moveDownDisabled ? { pointerEvents: 'none' } : undefined}
                  />
                }
              >
                <Icon size="sm" color={moveDownDisabled ? 'muted' : undefined}>
                  <ChevronDown />
                </Icon>
              </TooltipTrigger>
              <TooltipContent>Move row down</TooltipContent>
            </Tooltip>
          </Row>
          <Row alignItems="center" gap="2">
            <Button
              size="sm"
              variant="outline"
              onClick={handleAddColumn}
              disabled={addColumnDisabled}
            >
              <Icon size="sm">
                <Plus />
              </Icon>
              <Text size="sm">Add column</Text>
            </Button>
            <Box height="20px" border="left" />
            <Tooltip>
              <TooltipTrigger
                delay={0}
                render={
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-label="Remove row"
                    onClick={() => onRemove(rowId)}
                    disabled={removeRowDisabled}
                    style={removeRowDisabled ? { pointerEvents: 'none' } : undefined}
                  />
                }
              >
                <Icon size="sm" color={removeRowDisabled ? 'muted' : undefined}>
                  <X />
                </Icon>
              </TooltipTrigger>
              <TooltipContent>Remove row</TooltipContent>
            </Tooltip>
          </Row>
        </Row>
      )}
      <Group
        groupRef={handleGroupRef}
        style={{ height: 'auto', width: '100%', overflow: 'visible' }}
      >
        {columns?.map((column, index) => (
          <Fragment key={`${column.id}:${column.size ?? 'auto'}`}>
            <ResizablePanel
              id={column.id}
              minSize={MIN_COLUMN_WIDTH}
              defaultSize={column.size != null ? `${column.size}%` : undefined}
              style={{ display: 'flex', flexDirection: 'column', overflow: 'visible' }}
            >
              <BoardEditColumn
                {...column}
                columnIndex={index}
                columnCount={columns.length}
                canEdit={canEdit}
                onRemove={handleRemoveColumn}
                onMoveLeft={handleMoveColumnLeft}
                onMoveRight={handleMoveColumnRight}
                onSetComponent={handleSetComponent}
                canRemove={columns.length > 1}
              />
            </ResizablePanel>
            {index < columns.length - 1 && (
              <Separator
                style={{
                  width: RESIZER_SIZE,
                  alignSelf: 'stretch',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  outline: 'none',
                  boxShadow: 'none',
                  background: 'transparent',
                }}
              >
                <Row
                  width="100%"
                  height="100%"
                  alignItems="center"
                  justifyContent="center"
                  style={{ cursor: 'col-resize' }}
                >
                  <Icon size="sm">
                    <GripVertical />
                  </Icon>
                </Row>
              </Separator>
            )}
          </Fragment>
        ))}
      </Group>
    </Column>
  );
}
