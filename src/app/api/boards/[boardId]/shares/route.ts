import { z } from 'zod';
import {
  clearBoardEntity,
  getBoardEntityParamKey,
  getBoardType,
  getShareBoardEntity,
  isScopedBoardType,
  setBoardEntity,
} from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import { uuid } from '@/lib/crypto';
import { getRandomChars } from '@/lib/generate';
import { parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { anyObjectParam, filterParams, pagingParams } from '@/lib/schema';
import type { BoardParameters, ShareParameters } from '@/lib/types';
import { canUpdateBoard, canViewBoard, canViewBoardEntities } from '@/permissions';
import { createShare, getBoard, getSharesByEntityId } from '@/queries/prisma';

export async function GET(request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const schema = z.object({
    ...filterParams,
    ...pagingParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { boardId } = await params;
  const { page, pageSize, search } = query;

  // Listing returns every share slug, so it requires a signed-in user's own access.
  // A share token for this board does not grant it.
  if (!(await canViewBoard({ user: auth.user }, boardId))) {
    return unauthorized();
  }

  const data = await getSharesByEntityId(boardId, {
    page,
    pageSize,
    search,
  });

  return json(data);
}

export async function POST(request: Request, { params }: { params: Promise<{ boardId: string }> }) {
  const schema = z.object({
    name: z.string().max(200),
    parameters: anyObjectParam.optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { boardId } = await params;
  const { name, parameters } = body;
  let shareParameters = (parameters ?? {}) as ShareParameters;

  if (!(await canUpdateBoard(auth, boardId))) {
    return unauthorized();
  }

  const board = await getBoard(boardId);

  if (!board) {
    return unauthorized();
  }

  const boardType = getBoardType({
    type: board.type,
    parameters: board.parameters as BoardParameters,
  });

  if (isScopedBoardType(boardType)) {
    const shareEntity = getShareBoardEntity(
      { type: board.type, parameters: board.parameters as BoardParameters },
      shareParameters,
    );

    if (!shareEntity.entityId) {
      return badRequest({ message: 'A data source must be selected to share this board.' });
    }

    if (
      !(await canViewBoardEntities(
        auth,
        boardType,
        setBoardEntity({}, boardType, shareEntity.entityId),
      ))
    ) {
      return badRequest({ message: 'Board share contains an inaccessible entity.' });
    }

    const paramKey = getBoardEntityParamKey(shareEntity.entityType);
    const cleaned = clearBoardEntity(shareParameters as BoardParameters) as ShareParameters;
    shareParameters = paramKey ? { ...cleaned, [paramKey]: shareEntity.entityId } : cleaned;
  }

  const share = await createShare({
    id: uuid(),
    entityId: boardId,
    shareType: ENTITY_TYPE.board,
    name,
    slug: getRandomChars(16),
    parameters: shareParameters,
  });

  return json(share);
}
