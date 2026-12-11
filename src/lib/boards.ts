import {
  isBoardComponentFixedEntityOnly,
  isBoardComponentSupportedByEntityType,
} from './boardComponentCompatibility';
import type { Board, BoardComponentConfig, BoardParameters, ShareParameters } from './types';

export const BOARD_TYPES = {
  dashboard: 'dashboard',
  mixed: 'mixed',
  website: 'website',
  pixel: 'pixel',
  link: 'link',
} as const;

export const BOARD_ENTITY_TYPES = {
  website: 'website',
  pixel: 'pixel',
  link: 'link',
} as const;

export type BoardType = (typeof BOARD_TYPES)[keyof typeof BOARD_TYPES];
export type BoardEntityType = (typeof BOARD_ENTITY_TYPES)[keyof typeof BOARD_ENTITY_TYPES];

const boardTypes = new Set<string>(Object.values(BOARD_TYPES));

export function getLegacyBoardType(parameters?: BoardParameters): BoardType {
  if (parameters?.pixelId) {
    return BOARD_TYPES.pixel;
  }

  if (parameters?.linkId) {
    return BOARD_TYPES.link;
  }

  if (parameters?.websiteId) {
    return BOARD_TYPES.website;
  }

  return BOARD_TYPES.mixed;
}

export function normalizeBoardType(type?: string): BoardType | undefined {
  if (type === 'open') {
    return BOARD_TYPES.mixed;
  }

  if (type && boardTypes.has(type)) {
    return type as BoardType;
  }

  return undefined;
}

export function getBoardType(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
  { coerceDashboard = false }: { coerceDashboard?: boolean } = {},
): BoardType {
  const type = board?.type;

  if (type === BOARD_TYPES.dashboard && coerceDashboard) {
    return getLegacyBoardType(board?.parameters);
  }

  const normalizedType = normalizeBoardType(type);

  if (normalizedType) {
    return normalizedType;
  }

  return getLegacyBoardType(board?.parameters);
}

export function isOpenBoardType(type?: string) {
  return type === BOARD_TYPES.mixed || type === BOARD_TYPES.dashboard || type === 'open';
}

export function isScopedBoardType(type?: string) {
  return type === BOARD_TYPES.website || type === BOARD_TYPES.pixel || type === BOARD_TYPES.link;
}

export function requiresBoardEntity(type?: string) {
  return isScopedBoardType(type);
}

export function getBoardEntityType(
  boardOrType?: string | Pick<Board, 'type' | 'parameters'> | Partial<Board>,
): BoardEntityType | undefined {
  const type =
    typeof boardOrType === 'string' ? normalizeBoardType(boardOrType) : getBoardType(boardOrType);

  if (type === BOARD_TYPES.website) {
    return BOARD_ENTITY_TYPES.website;
  }

  if (type === BOARD_TYPES.pixel) {
    return BOARD_ENTITY_TYPES.pixel;
  }

  if (type === BOARD_TYPES.link) {
    return BOARD_ENTITY_TYPES.link;
  }

  return undefined;
}

export function getBoardEntityParamKey(
  entityType?: BoardEntityType,
): 'websiteId' | 'pixelId' | 'linkId' | undefined {
  if (entityType === BOARD_ENTITY_TYPES.website) {
    return 'websiteId';
  }

  if (entityType === BOARD_ENTITY_TYPES.pixel) {
    return 'pixelId';
  }

  if (entityType === BOARD_ENTITY_TYPES.link) {
    return 'linkId';
  }

  return undefined;
}

export function getBoardEntity(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
  overrideEntityId?: string,
): {
  entityType?: BoardEntityType;
  entityId?: string;
} {
  const entityType = getBoardEntityType(board);

  if (!entityType) {
    return {};
  }

  const paramKey = getBoardEntityParamKey(entityType);

  return {
    entityType,
    entityId: overrideEntityId || (paramKey ? board?.parameters?.[paramKey] : undefined),
  };
}

export function getShareBoardEntity(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
  shareParameters?: ShareParameters | null,
): {
  entityType?: BoardEntityType;
  entityId?: string;
} {
  const entityType = getBoardEntityType(board);

  if (!entityType) {
    return {};
  }

  const paramKey = getBoardEntityParamKey(entityType);
  const shareEntityId = paramKey ? shareParameters?.[paramKey] : undefined;

  return {
    entityType,
    entityId:
      (typeof shareEntityId === 'string' && shareEntityId ? shareEntityId : undefined) ||
      (paramKey ? board?.parameters?.[paramKey] : undefined),
  };
}

export function getComponentEntity(config?: BoardComponentConfig): {
  entityType?: BoardEntityType;
  entityId?: string;
} {
  if (config?.entityType && config?.entityId) {
    return {
      entityType: config.entityType,
      entityId: config.entityId,
    };
  }

  if (config?.websiteId) {
    return {
      entityType: BOARD_ENTITY_TYPES.website,
      entityId: config.websiteId,
    };
  }

  return {};
}

export function getResolvedComponentEntity(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
  config?: BoardComponentConfig,
  activeEntityId?: string,
) {
  const boardEntity = getBoardEntity(board, activeEntityId);

  if (boardEntity.entityType) {
    return boardEntity;
  }

  return getComponentEntity(config);
}

export function isBoardComponentSupported(
  componentType: string,
  entityType?: BoardEntityType,
  boardType?: BoardType,
) {
  if (!isBoardComponentSupportedByEntityType(componentType, entityType)) {
    return false;
  }

  if (boardType && isScopedBoardType(boardType) && isBoardComponentFixedEntityOnly(componentType)) {
    return false;
  }

  return true;
}

export function getFirstBoardComponentEntity(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
) {
  for (const row of board?.parameters?.rows ?? []) {
    for (const column of row.columns ?? []) {
      const entity = getComponentEntity(column.component);

      if (entity.entityId) {
        return entity;
      }
    }
  }

  return {};
}

export function getBoardEntityIds(board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>): {
  websiteIds: string[];
  pixelIds: string[];
  linkIds: string[];
} {
  const websiteIds = new Set<string>();
  const pixelIds = new Set<string>();
  const linkIds = new Set<string>();
  const boardEntity = getBoardEntity(board);

  if (boardEntity.entityType === BOARD_ENTITY_TYPES.website && boardEntity.entityId) {
    websiteIds.add(boardEntity.entityId);
  } else if (boardEntity.entityType === BOARD_ENTITY_TYPES.pixel && boardEntity.entityId) {
    pixelIds.add(boardEntity.entityId);
  } else if (boardEntity.entityType === BOARD_ENTITY_TYPES.link && boardEntity.entityId) {
    linkIds.add(boardEntity.entityId);
  }

  if (board?.parameters?.websiteId) {
    websiteIds.add(board.parameters.websiteId);
  }

  if (board?.parameters?.pixelId) {
    pixelIds.add(board.parameters.pixelId);
  }

  if (board?.parameters?.linkId) {
    linkIds.add(board.parameters.linkId);
  }

  for (const row of board?.parameters?.rows ?? []) {
    for (const column of row.columns ?? []) {
      const entity = getComponentEntity(column.component);

      if (entity.entityType === BOARD_ENTITY_TYPES.website && entity.entityId) {
        websiteIds.add(entity.entityId);
      } else if (entity.entityType === BOARD_ENTITY_TYPES.pixel && entity.entityId) {
        pixelIds.add(entity.entityId);
      } else if (entity.entityType === BOARD_ENTITY_TYPES.link && entity.entityId) {
        linkIds.add(entity.entityId);
      }
    }
  }

  return {
    websiteIds: [...websiteIds],
    pixelIds: [...pixelIds],
    linkIds: [...linkIds],
  };
}

export function getShareBoardEntityIds(
  board?: Pick<Board, 'type' | 'parameters'> | Partial<Board>,
  shareParameters?: ShareParameters | null,
): {
  websiteIds: string[];
  pixelIds: string[];
  linkIds: string[];
} {
  const shareEntity = getShareBoardEntity(board, shareParameters);

  if (shareEntity.entityType) {
    return {
      websiteIds:
        shareEntity.entityType === BOARD_ENTITY_TYPES.website && shareEntity.entityId
          ? [shareEntity.entityId]
          : [],
      pixelIds:
        shareEntity.entityType === BOARD_ENTITY_TYPES.pixel && shareEntity.entityId
          ? [shareEntity.entityId]
          : [],
      linkIds:
        shareEntity.entityType === BOARD_ENTITY_TYPES.link && shareEntity.entityId
          ? [shareEntity.entityId]
          : [],
    };
  }

  return getBoardEntityIds(board);
}

export function clearBoardEntity(parameters: BoardParameters = {}): BoardParameters {
  const { websiteId, pixelId, linkId, ...rest } = parameters;

  return rest;
}

export function setBoardEntity(
  parameters: BoardParameters = {},
  type: BoardType,
  entityId?: string,
): BoardParameters {
  const next = clearBoardEntity(parameters);

  if (type === BOARD_TYPES.website && entityId) {
    next.websiteId = entityId;
  }

  if (type === BOARD_TYPES.pixel && entityId) {
    next.pixelId = entityId;
  }

  if (type === BOARD_TYPES.link && entityId) {
    next.linkId = entityId;
  }

  return next;
}
