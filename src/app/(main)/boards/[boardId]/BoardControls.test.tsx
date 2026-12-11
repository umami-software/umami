import { describe, expect, test, vi } from 'vitest';
import { BoardContext } from '@/app/(main)/boards/BoardProvider';
import { ShareContext } from '@/app/share/ShareProvider';
import { BOARD_ENTITY_TYPES, BOARD_TYPES } from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import type { Board } from '@/lib/types';
import { render, screen } from '@/test/render';
import { BoardControls } from './BoardControls';

vi.mock('@/app/(main)/boards/BoardEntitySelect', () => ({
  BoardEntitySelect: ({
    entityType,
    entityId,
    onChange,
  }: {
    entityType: string;
    entityId?: string;
    onChange?: (id: string) => void;
  }) => (
    <button
      type="button"
      data-test={`board-entity-select-${entityType}`}
      onClick={() => onChange?.(`${entityType}-2`)}
    >
      {entityId || `Select ${entityType}`}
    </button>
  ),
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: ({
    websiteId,
    children,
  }: {
    websiteId?: string;
    children?: React.ReactNode;
  }) => (
    <div data-test="website-controls" data-website-id={websiteId ?? ''}>
      {children}
    </div>
  ),
}));

vi.mock('@/app/(main)/pixels/[pixelId]/PixelControls', () => ({
  PixelControls: ({ pixelId, children }: { pixelId?: string; children?: React.ReactNode }) => (
    <div data-test="pixel-controls" data-pixel-id={pixelId ?? ''}>
      {children}
    </div>
  ),
}));

vi.mock('@/app/(main)/links/[linkId]/LinkControls', () => ({
  LinkControls: ({ linkId, children }: { linkId?: string; children?: React.ReactNode }) => (
    <div data-test="link-controls" data-link-id={linkId ?? ''}>
      {children}
    </div>
  ),
}));

describe('BoardControls', () => {
  test('renders a source switcher on scoped website boards and calls setEntityId on change', async () => {
    const setEntityId = vi.fn();
    const board: Partial<Board> = {
      type: BOARD_TYPES.website,
      parameters: {},
    };

    const { user } = render(
      <BoardContext.Provider
        value={{
          board,
          editing: false,
          entityType: BOARD_ENTITY_TYPES.website,
          entityId: 'website-1',
          setEntityId,
          updateBoard: () => {},
          saveBoard: async () => board as Board,
          isPending: false,
          registerLayoutGetter: () => {},
        }}
      >
        <BoardControls />
      </BoardContext.Provider>,
    );

    const switcher = screen.getByTestId('board-entity-select-website');
    expect(switcher).toHaveTextContent('website-1');
    expect(screen.getByTestId('website-controls')).toHaveAttribute('data-website-id', 'website-1');

    await user.click(switcher);
    expect(setEntityId).toHaveBeenCalledWith('website-2');
  });

  test('hides the source switcher on public board share pages', () => {
    const board: Partial<Board> = {
      type: BOARD_TYPES.website,
      parameters: {},
    };

    render(
      <ShareContext.Provider
        value={{
          shareId: 'share-1',
          slug: 'slug',
          shareType: ENTITY_TYPE.board,
          boardId: 'board-1',
          websiteIds: ['website-1'],
          parameters: { websiteId: 'website-1' },
          token: 'token',
        }}
      >
        <BoardContext.Provider
          value={{
            board,
            editing: false,
            entityType: BOARD_ENTITY_TYPES.website,
            entityId: 'website-1',
            updateBoard: () => {},
            saveBoard: async () => board as Board,
            isPending: false,
            registerLayoutGetter: () => {},
          }}
        >
          <BoardControls />
        </BoardContext.Provider>
      </ShareContext.Provider>,
    );

    expect(screen.queryByTestId('board-entity-select-website')).not.toBeInTheDocument();
    expect(screen.getByTestId('website-controls')).toHaveAttribute('data-website-id', 'website-1');
  });

  test('does not render a source switcher on multiple-source boards', () => {
    const board: Partial<Board> = {
      type: BOARD_TYPES.mixed,
      parameters: {
        rows: [
          {
            id: 'row-1',
            columns: [
              {
                id: 'col-1',
                component: {
                  type: 'WebsiteChart',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'site-1',
                },
              },
            ],
          },
        ],
      },
    };

    render(
      <BoardContext.Provider
        value={{
          board,
          editing: false,
          updateBoard: () => {},
          saveBoard: async () => board as Board,
          isPending: false,
          registerLayoutGetter: () => {},
        }}
      >
        <BoardControls />
      </BoardContext.Provider>,
    );

    expect(screen.queryByTestId('board-entity-select-website')).not.toBeInTheDocument();
    expect(screen.getByTestId('website-controls')).toHaveAttribute('data-website-id', 'site-1');
  });
});
