'use client';
import { Loading, useToast } from '@umami/react-zen';
import { createContext, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { v4 as uuid } from 'uuid';
import {
  useApi,
  useLinksQuery,
  useMessages,
  useModified,
  useNavigation,
  usePixelsQuery,
  useShare,
  useUserWebsitesQuery,
} from '@/components/hooks';
import { useBoardQuery } from '@/components/hooks/queries/useBoardQuery';
import {
  BOARD_ENTITY_TYPES,
  BOARD_TYPES,
  type BoardEntityType,
  getBoardEntity,
  getBoardEntityParamKey,
  getBoardEntityType,
  getBoardType,
  getShareBoardEntity,
} from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import type { Board, BoardParameters, BoardRow } from '@/lib/types';
import { useApp } from '@/store/app';
import { getComponentDefinition } from './boardComponentRegistry';

export type LayoutGetter = () => Partial<BoardParameters> | null;

export interface BoardContextValue {
  board: Partial<Board>;
  editing: boolean;
  entityType?: BoardEntityType;
  entityId?: string;
  setEntityId?: (entityId: string) => void;
  updateBoard: (data: Partial<Board>) => void;
  saveBoard: () => Promise<Board>;
  isPending: boolean;
  registerLayoutGetter: (getter: LayoutGetter) => void;
}

export const BoardContext = createContext<BoardContextValue>(null);

const userSelector = (state: { user: { id?: string } | null }) => state.user;

export function createEmptyBoardRow(): BoardRow {
  return { id: uuid(), columns: [{ id: uuid(), component: null }] };
}

const createDefaultBoard = (): Partial<Board> => ({
  type: BOARD_TYPES.mixed,
  name: '',
  description: '',
  parameters: {
    rows: [createEmptyBoardRow()],
  },
});

export function sanitizeBoardParameters(
  parameters?: BoardParameters,
  { ensureRow = false }: { ensureRow?: boolean } = {},
): BoardParameters | undefined {
  if (!parameters?.rows?.length) {
    if (!ensureRow) {
      return parameters;
    }

    return {
      ...parameters,
      rows: [createEmptyBoardRow()],
    };
  }

  return {
    ...parameters,
    rows: parameters.rows.map(row => ({
      ...row,
      columns: row.columns.map(column => {
        if (column.component && !getComponentDefinition(column.component.type)) {
          return {
            ...column,
            component: null,
          };
        }

        return column;
      }),
    })),
  };
}

function normalizeBoard(data: Board, editing: boolean): Partial<Board> {
  return {
    ...data,
    type: getBoardType(data, { coerceDashboard: true }),
    parameters: sanitizeBoardParameters(data.parameters, { ensureRow: editing }),
  };
}

export function BoardProvider({
  boardId,
  editing = false,
  children,
}: {
  boardId?: string;
  editing?: boolean;
  children: ReactNode;
}) {
  const { data, isFetching, isLoading } = useBoardQuery(boardId);
  const { post, useMutation } = useApi();
  const { touch } = useModified();
  const { toast } = useToast();
  const { t, labels, messages } = useMessages();
  const { router, renderUrl, teamId, query, updateParams } = useNavigation();
  const share = useShare();
  const user = useApp(userSelector);

  const [board, setBoard] = useState<Partial<Board>>(() =>
    data ? normalizeBoard(data, editing) : createDefaultBoard(),
  );
  const boardRef = useRef<Partial<Board>>(board);
  const lastSyncedRef = useRef<{ data: Board; editing: boolean } | null>(
    data ? { data, editing } : null,
  );
  const layoutGetterRef = useRef<LayoutGetter | null>(null);

  const registerLayoutGetter = useCallback((getter: LayoutGetter) => {
    layoutGetterRef.current = getter;
  }, []);

  useEffect(() => {
    if (
      data &&
      (lastSyncedRef.current?.data !== data || lastSyncedRef.current?.editing !== editing)
    ) {
      const nextBoard = normalizeBoard(data, editing);

      lastSyncedRef.current = { data, editing };
      boardRef.current = nextBoard;
      setBoard(nextBoard);
    }
  }, [data, editing]);

  const isBoardShare = share?.shareType === ENTITY_TYPE.board;
  const entityType = getBoardEntityType(board);
  const paramKey = getBoardEntityParamKey(entityType);
  const queryEntityId = paramKey ? query?.[paramKey] : undefined;
  const [selectedEntityId, setSelectedEntityId] = useState<string | undefined>(queryEntityId);

  useEffect(() => {
    setSelectedEntityId(queryEntityId);
  }, [boardId, queryEntityId]);

  const resolvedTeamId = board.teamId ?? teamId;
  const legacyEntityId = getBoardEntity(board).entityId;
  const needsDefaultEntity =
    !isBoardShare && !!entityType && !queryEntityId && !selectedEntityId && !legacyEntityId;

  const { data: defaultWebsites } = useUserWebsitesQuery(
    { userId: user?.id, teamId: resolvedTeamId },
    { pageSize: 1 },
    { enabled: needsDefaultEntity && entityType === BOARD_ENTITY_TYPES.website },
  );
  const { data: defaultPixels } = usePixelsQuery(
    { teamId: resolvedTeamId },
    { pageSize: 1 },
    { enabled: needsDefaultEntity && entityType === BOARD_ENTITY_TYPES.pixel },
  );
  const { data: defaultLinks } = useLinksQuery(
    { teamId: resolvedTeamId },
    { pageSize: 1 },
    { enabled: needsDefaultEntity && entityType === BOARD_ENTITY_TYPES.link },
  );

  const defaultEntityId =
    entityType === BOARD_ENTITY_TYPES.website
      ? defaultWebsites?.data?.[0]?.id
      : entityType === BOARD_ENTITY_TYPES.pixel
        ? defaultPixels?.data?.[0]?.id
        : entityType === BOARD_ENTITY_TYPES.link
          ? defaultLinks?.data?.[0]?.id
          : undefined;

  const shareFallbackEntityId =
    entityType === BOARD_ENTITY_TYPES.website
      ? share?.websiteIds?.[0]
      : entityType === BOARD_ENTITY_TYPES.pixel
        ? share?.pixelIds?.[0]
        : entityType === BOARD_ENTITY_TYPES.link
          ? share?.linkIds?.[0]
          : undefined;

  const entityId = entityType
    ? isBoardShare
      ? getShareBoardEntity(board, share?.parameters).entityId || shareFallbackEntityId
      : selectedEntityId || queryEntityId || legacyEntityId || defaultEntityId
    : undefined;

  const setEntityId = useCallback(
    (nextEntityId: string) => {
      setSelectedEntityId(nextEntityId);

      if (paramKey && nextEntityId) {
        // Segments and cohorts belong to one website, so switching has to clear them.
        router.replace(
          updateParams({ [paramKey]: nextEntityId, segment: undefined, cohort: undefined }),
        );
      }
    },
    [paramKey, router, updateParams],
  );

  const { mutateAsync, isPending } = useMutation({
    mutationFn: (boardData: Partial<Board>) => {
      if (boardData.id) {
        return post(`/boards/${boardData.id}`, boardData);
      }
      return post('/boards', {
        ...boardData,
        type: boardData.type || BOARD_TYPES.mixed,
        slug: '',
        teamId,
      });
    },
  });

  const updateBoard = useCallback((data: Partial<Board>) => {
    setBoard(current => {
      const nextBoard = { ...current, ...data };
      boardRef.current = nextBoard;

      return nextBoard;
    });
  }, []);

  const saveBoard = useCallback(async () => {
    const currentBoard = boardRef.current;
    const defaultName = t(labels.untitled);

    // Get current layout sizes from BoardEditBody if registered
    const layoutData = layoutGetterRef.current?.();
    const parameters = sanitizeBoardParameters(
      layoutData ? { ...currentBoard.parameters, ...layoutData } : currentBoard.parameters,
    );

    const result = await mutateAsync({
      ...currentBoard,
      name: currentBoard.name || defaultName,
      parameters,
    });

    toast(t(messages.saved));
    touch('boards');

    if (currentBoard.id) {
      touch(`board:${currentBoard.id}`);
    } else if (result?.id) {
      router.push(renderUrl(`/boards/${result.id}`));
    }

    return result;
  }, [mutateAsync, toast, t, labels.untitled, messages.saved, touch, router, renderUrl]);

  if (boardId && isFetching && isLoading) {
    return <Loading placement="absolute" />;
  }

  return (
    <BoardContext.Provider
      value={{
        board,
        editing,
        entityType,
        entityId,
        setEntityId,
        updateBoard,
        saveBoard,
        isPending,
        registerLayoutGetter,
      }}
    >
      {children}
    </BoardContext.Provider>
  );
}
