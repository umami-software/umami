import { expect, test } from 'vitest';
import {
  BOARD_ENTITY_TYPES,
  BOARD_TYPES,
  getResolvedComponentEntity,
  getShareBoardEntity,
  getShareBoardEntityIds,
} from './boards';

test('getResolvedComponentEntity uses activeEntityId on scoped boards', () => {
  expect(
    getResolvedComponentEntity(
      { type: BOARD_TYPES.website, parameters: { websiteId: 'legacy-site' } },
      { type: 'WebsiteChart' },
      'active-site',
    ),
  ).toEqual({
    entityType: BOARD_ENTITY_TYPES.website,
    entityId: 'active-site',
  });

  expect(
    getResolvedComponentEntity(
      { type: BOARD_TYPES.website, parameters: {} },
      { type: 'WebsiteChart' },
    ),
  ).toEqual({
    entityType: BOARD_ENTITY_TYPES.website,
    entityId: undefined,
  });
});

test('getShareBoardEntity and getShareBoardEntityIds resolve scoped share targets without leaking legacy entities', () => {
  const board = { type: BOARD_TYPES.website, parameters: { websiteId: 'default-site' } };

  expect(getShareBoardEntity(board, { websiteId: 'shared-site' })).toEqual({
    entityType: BOARD_ENTITY_TYPES.website,
    entityId: 'shared-site',
  });
  expect(getShareBoardEntityIds(board, { websiteId: 'shared-site' })).toEqual({
    websiteIds: ['shared-site'],
    pixelIds: [],
    linkIds: [],
  });
  expect(getShareBoardEntityIds(board, {})).toEqual({
    websiteIds: ['default-site'],
    pixelIds: [],
    linkIds: [],
  });
});
