import { Button, Column, Icon, Row, Text } from '@umami/react-zen';
import { produce } from 'immer';
import { useEffect, useRef } from 'react';
import type { GroupImperativeHandle } from 'react-resizable-panels';
import { createEmptyBoardRow } from '@/app/(main)/boards/BoardProvider';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useBoard } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { getBoardEntity, getBoardType, requiresBoardEntity } from '@/lib/boards';
import { BoardEditRow } from './BoardEditRow';

export function BoardEditBody({ requiresBoardWebsite = true }: { requiresBoardWebsite?: boolean }) {
  const { board, updateBoard, registerLayoutGetter } = useBoard();
  const columnGroupRefs = useRef<Map<string, GroupImperativeHandle>>(new Map());
  const bottomRef = useRef<HTMLDivElement>(null);
  const shouldScrollRef = useRef(false);

  useEffect(() => {
    registerLayoutGetter(() => {
      const rows = board?.parameters?.rows;

      if (!rows?.length) return null;

      const updatedRows = rows.map(({ size: _size, ...row }) => {
        const columnGroupRef = columnGroupRefs.current.get(row.id);
        const columnLayout = columnGroupRef?.getLayout();

        const updatedColumns = row.columns.map(col => ({
          ...col,
          size: columnLayout?.[col.id],
        }));

        return {
          ...row,
          columns: updatedColumns,
        };
      });

      return { rows: updatedRows };
    });
  }, [registerLayoutGetter, board?.parameters?.rows]);

  const registerColumnGroupRef = (rowId: string, ref: GroupImperativeHandle | null) => {
    if (ref) {
      columnGroupRefs.current.set(rowId, ref);
    } else {
      columnGroupRefs.current.delete(rowId);
    }
  };

  useEffect(() => {
    if (board && !board.parameters?.rows?.length) {
      updateBoard({
        parameters: produce(board.parameters ?? {}, draft => {
          draft.rows = [createEmptyBoardRow()];
        }),
      });
    }
  }, [board, updateBoard]);

  const handleAddRow = () => {
    shouldScrollRef.current = true;
    updateBoard({
      parameters: produce(board.parameters ?? {}, draft => {
        if (!draft.rows) {
          draft.rows = [];
        }
        draft.rows.push(createEmptyBoardRow());
      }),
    });
  };

  const handleRemoveRow = (id: string) => {
    updateBoard({
      parameters: produce(board.parameters ?? {}, draft => {
        if (!draft.rows || draft.rows.length <= 1) {
          return;
        }

        draft.rows = draft.rows.filter(row => row?.id !== id);
      }),
    });
  };

  const handleMoveRowUp = (id: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        if (!draft.rows) return;

        const index = draft.rows.findIndex(row => row.id === id);
        if (index > 0) {
          const temp = draft.rows[index - 1];
          draft.rows[index - 1] = draft.rows[index];
          draft.rows[index] = temp;
        }
      }),
    });
  };

  const handleMoveRowDown = (id: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        if (!draft.rows) return;

        const index = draft.rows.findIndex(row => row.id === id);
        if (index < draft.rows.length - 1) {
          const temp = draft.rows[index + 1];
          draft.rows[index + 1] = draft.rows[index];
          draft.rows[index] = temp;
        }
      }),
    });
  };

  const boardType = getBoardType(board);
  const { entityId } = getBoardEntity(board);
  const canEdit = requiresBoardWebsite ? !requiresBoardEntity(boardType) || !!entityId : true;
  const rows = board?.parameters?.rows ?? [];

  useEffect(() => {
    if (!shouldScrollRef.current) return;
    shouldScrollRef.current = false;

    const frame = requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' });
    });

    return () => cancelAnimationFrame(frame);
  }, [rows.length]);

  return (
    <Column gap={SECTION_GAP}>
      {rows.map((row, index) => (
        <BoardEditRow
          key={row.id}
          {...row}
          rowId={row.id}
          rowIndex={index}
          rowCount={rows.length}
          canEdit={canEdit}
          onRemove={handleRemoveRow}
          onMoveUp={handleMoveRowUp}
          onMoveDown={handleMoveRowDown}
          onRegisterRef={registerColumnGroupRef}
        />
      ))}
      {canEdit && (
        <Row>
          <Button variant="outline" onClick={handleAddRow}>
            <Icon size="sm">
              <Plus />
            </Icon>
            <Text>Add row</Text>
          </Button>
        </Row>
      )}
      <div ref={bottomRef} />
    </Column>
  );
}
