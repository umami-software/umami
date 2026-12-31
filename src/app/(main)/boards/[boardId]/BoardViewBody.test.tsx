import { describe, expect, test, vi } from 'vitest';
import { BoardContext } from '@/app/(main)/boards/BoardProvider';
import { ShareContext, type ShareData } from '@/app/share/ShareProvider';
import { BOARD_ENTITY_TYPES, BOARD_TYPES } from '@/lib/boards';
import { ENTITY_TYPE } from '@/lib/constants';
import type { Board } from '@/lib/types';
import { render, screen } from '@/test/render';
import { BoardViewBody } from './BoardViewBody';

vi.mock('./BoardComponentRenderer', () => ({
  BoardComponentRenderer: ({ config }: { config: { type: string; title?: string } }) => (
    <div data-test={`component-${config.type}`}>{config.type}</div>
  ),
}));

vi.mock('../useBoardEntityAvailability', () => ({
  useBoardEntityAvailability: (_entityType?: string, entityId?: string) => ({
    isLoading: false,
    isUnavailable: entityId === 'missing-site',
  }),
}));

vi.mock('../useBoardEntityBadgeProps', () => ({
  useBoardEntityBadgeProps: (entityType?: string, entityId?: string, enabled = true) => {
    if (!enabled || !entityType || !entityId) return null;
    return { type: entityType, name: `Site ${entityId}`, domain: `${entityId}.example.com` };
  },
}));

function renderBoardView(board: Partial<Board>, route = '/', share?: ShareData) {
  return render(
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
      <ShareContext.Provider value={share}>
        <BoardViewBody />
      </ShareContext.Provider>
    </BoardContext.Provider>,
    { route },
  );
}

describe('BoardViewBody', () => {
  const mixedBoard: Partial<Board> = {
    type: BOARD_TYPES.mixed,
    parameters: {
      rows: [
        {
          id: 'row-1',
          columns: Object.values(BOARD_ENTITY_TYPES).map(entityType => ({
            id: entityType,
            component: { type: 'MetricsTable', entityType, entityId: entityType + '-1' },
          })),
        },
      ],
    },
  };

  test('links each badge to its own entity with the board team and date range', () => {
    renderBoardView(mixedBoard, '/teams/abc/boards/def?date=7day');
    for (const type of ['website', 'pixel', 'link']) {
      const badge = screen.getByRole('link', { name: `Site ${type}-1` });
      expect(badge).toHaveAttribute('data-slot', 'badge');
      expect(badge).toHaveAttribute('href', `/teams/abc/${type}s/${type}-1?date=7day`);
    }
  });

  test('keeps board filters on badge links but drops the segment and cohort, which belong to one website', () => {
    renderBoardView(mixedBoard, '/boards/def?date=7day&path=eq.%2Fshop&segment=s1&cohort=c1');
    expect(screen.getByRole('link', { name: 'Site website-1' })).toHaveAttribute(
      'href',
      '/websites/website-1?date=7day&path=eq.%2Fshop',
    );
  });

  test('keeps badges visible without links on shared boards', () => {
    renderBoardView(mixedBoard, '/share/slug', {
      shareId: 'share-1',
      slug: 'slug',
      shareType: ENTITY_TYPE.board,
      boardId: 'board-1',
      parameters: {},
      token: 'token',
    });
    expect(screen.getAllByText(/^Site /)).toHaveLength(3);
    expect(screen.queryByRole('link')).toBeNull();
  });

  test('places title, badge, and description outside the card and avoids double-boxing self-framed components', () => {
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
                  type: 'WebsiteMetricsBar',
                  title: 'Metrics bar',
                  description: 'Key metrics summary',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w1',
                },
              },
              {
                id: 'col-2',
                component: {
                  type: 'MetricsTable',
                  title: 'Metrics table',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w1',
                },
              },
            ],
          },
          {
            id: 'row-2',
            columns: [
              {
                id: 'col-3',
                component: {
                  type: 'EventsChart',
                  title: 'Events chart',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w2',
                },
              },
              {
                id: 'col-4',
                component: {
                  type: 'WorldMap',
                  title: 'World map',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w2',
                },
              },
              {
                id: 'col-5',
                component: {
                  type: 'TextBlock',
                  title: 'Notes',
                  props: { text: 'hello' },
                },
              },
            ],
          },
        ],
      },
    };

    renderBoardView(board);

    // Headings and badges sit outside card containers
    for (const headingName of [
      'Metrics bar',
      'Metrics table',
      'Events chart',
      'World map',
      'Notes',
    ]) {
      const heading = screen.getByRole('heading', { name: headingName });
      expect(heading.closest<HTMLElement>('[data-slot="panel"]')).toBeNull();
    }
    expect(
      screen.getByText('Key metrics summary').closest<HTMLElement>('[data-slot="panel"]'),
    ).toBeNull();
    expect(
      screen.getAllByText('Site w1')[0].closest<HTMLElement>('[data-slot="panel"]'),
    ).toBeNull();
    expect(screen.getAllByText('Site w1')[0]).toHaveAttribute('href', '/websites/w1');

    // Self-framed components rest directly on the page (no outer Panel card)
    expect(
      screen.getByTestId('component-WebsiteMetricsBar').closest<HTMLElement>('[data-slot="panel"]'),
    ).toBeNull();
    expect(
      screen.getByTestId('component-MetricsTable').closest<HTMLElement>('[data-slot="panel"]'),
    ).toBeNull();

    // Bare components rest in a single Panel card
    const eventsCard = screen
      .getByTestId('component-EventsChart')
      .closest<HTMLElement>('[data-slot="panel"]');
    expect(eventsCard).not.toBeNull();
    expect(eventsCard.style.getPropertyValue('--zen-base-border-width')).toBe('1px');
    expect(eventsCard.style.getPropertyValue('--zen-base-padding-block')).toBe('var(--space-6)');

    const textCard = screen
      .getByTestId('component-TextBlock')
      .closest<HTMLElement>('[data-slot="panel"]');
    expect(textCard).not.toBeNull();
    expect(textCard.style.getPropertyValue('--zen-base-border-width')).toBe('1px');
    expect(textCard.style.getPropertyValue('--zen-base-padding-block')).toBe('var(--space-6)');

    // WorldMap rests in a flush Panel card (no padding)
    const mapCard = screen
      .getByTestId('component-WorldMap')
      .closest<HTMLElement>('[data-slot="panel"]');
    expect(mapCard).not.toBeNull();
    expect(mapCard.style.getPropertyValue('--zen-base-border-width')).toBe('1px');
    expect(mapCard.style.getPropertyValue('--zen-base-padding-block')).toBe('var(--space-0)');
    expect(mapCard.style.getPropertyValue('--zen-base-padding-inline')).toBe('var(--space-0)');
  });

  test('renders unavailable entity message inside a card while keeping header outside', () => {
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
                  type: 'MetricsTable',
                  title: 'Missing site table',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'missing-site',
                },
              },
            ],
          },
        ],
      },
    };

    renderBoardView(board);

    expect(screen.getByText('Site missing-site').closest('a')).toBeNull();
    expect(
      screen
        .getByRole('heading', { name: 'Missing site table' })
        .closest<HTMLElement>('[data-slot="panel"]'),
    ).toBeNull();
    expect(
      screen
        .getByText('Selected item is no longer available.')
        .closest<HTMLElement>('[data-slot="panel"]'),
    ).not.toBeNull();
  });
});
