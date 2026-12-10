import { describe, expect, test, vi } from 'vitest';
import { BoardContext } from '@/app/(main)/boards/BoardProvider';
import { BOARD_ENTITY_TYPES, BOARD_TYPES } from '@/lib/boards';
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

function renderBoardView(board: Partial<Board>) {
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
      <BoardViewBody />
    </BoardContext.Provider>,
  );
}

describe('BoardViewBody', () => {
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
      expect(heading.closest('.bg-card')).toBeNull();
    }
    expect(screen.getByText('Key metrics summary').closest('.bg-card')).toBeNull();
    expect(screen.getAllByText('Site w1')[0].closest('.bg-card')).toBeNull();

    // Self-framed components rest directly on the page (no outer Panel card)
    expect(screen.getByTestId('component-WebsiteMetricsBar').closest('.bg-card')).toBeNull();
    expect(screen.getByTestId('component-MetricsTable').closest('.bg-card')).toBeNull();

    // Bare components rest in a single Panel card
    const eventsCard = screen.getByTestId('component-EventsChart').closest('.bg-card');
    expect(eventsCard).not.toBeNull();
    expect(eventsCard).toHaveClass('border', 'py-6');

    const textCard = screen.getByTestId('component-TextBlock').closest('.bg-card');
    expect(textCard).not.toBeNull();
    expect(textCard).toHaveClass('border', 'py-6');

    // WorldMap rests in a flush Panel card (no padding)
    const mapCard = screen.getByTestId('component-WorldMap').closest('.bg-card');
    expect(mapCard).not.toBeNull();
    expect(mapCard).toHaveClass('border', 'py-0', 'px-0');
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

    expect(
      screen.getByRole('heading', { name: 'Missing site table' }).closest('.bg-card'),
    ).toBeNull();
    expect(
      screen.getByText('Selected item is no longer available.').closest('.bg-card'),
    ).not.toBeNull();
  });
});
