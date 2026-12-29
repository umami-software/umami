import { useState } from 'react';
import { describe, expect, test, vi } from 'vitest';
import { BoardContext, sanitizeBoardParameters } from '@/app/(main)/boards/BoardProvider';
import { BOARD_ENTITY_TYPES, BOARD_TYPES } from '@/lib/boards';
import type { Board } from '@/lib/types';
import { render, screen, waitFor } from '@/test/render';
import { BoardEditBody } from './BoardEditBody';

vi.mock('./BoardComponentRenderer', () => ({
  BoardComponentRenderer: ({ config }: { config: { type: string; title?: string } }) => (
    <div data-test={`component-${config.type}`}>{config.title || config.type}</div>
  ),
}));

vi.mock('../useBoardEntityAvailability', () => ({
  useBoardEntityAvailability: () => ({
    isLoading: false,
    isUnavailable: false,
  }),
}));

vi.mock('../useBoardEntityBadgeProps', () => ({
  useBoardEntityBadgeProps: (entityType?: string, entityId?: string, enabled = true) => {
    if (!enabled || !entityType || !entityId) return null;
    return { type: entityType, name: `Site ${entityId}`, domain: `${entityId}.example.com` };
  },
}));

function TestBoardEditor({ initialBoard }: { initialBoard: Partial<Board> }) {
  const [board, setBoard] = useState<Partial<Board>>(initialBoard);

  return (
    <BoardContext.Provider
      value={{
        board,
        editing: true,
        updateBoard: data => setBoard(current => ({ ...current, ...data })),
        saveBoard: async () => board as Board,
        isPending: false,
        registerLayoutGetter: () => {},
      }}
    >
      <BoardEditBody requiresBoardWebsite={false} />
    </BoardContext.Provider>
  );
}

function expectToolbarStyle(element: HTMLElement) {
  expect(element.style.getPropertyValue('--zen-base-padding')).toBe('var(--space-1)');
  expect(element.style.getPropertyValue('--zen-base-border-width')).toBe('1px');
  expect(element.style.getPropertyValue('--zen-base-background-color')).toBe(
    'var(--surface-secondary)',
  );
  expect(element.style.getPropertyValue('--zen-base-box-shadow')).toBe('var(--shadow-sm)');
}

describe('BoardEditBody', () => {
  test('renders row header controls, column shift/remove controls, and adds/moves/removes rows', async () => {
    const initialBoard: Partial<Board> = {
      type: BOARD_TYPES.mixed,
      parameters: {
        rows: [
          {
            id: 'row-1',
            columns: [{ id: 'col-1', component: null }],
          },
        ],
      },
    };

    const { user } = render(<TestBoardEditor initialBoard={initialBoard} />);

    // Single row & single column: move and remove row buttons disabled, no column shift/remove buttons
    expect(screen.queryByText('Row 1')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move row up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Move row down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Remove row' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Select component' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Remove column' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move column left' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Move column right' })).not.toBeInTheDocument();

    // Add row button is normal sized (not stretched to 100% width) and there are no vertical row resizers
    const addRowButton = screen.getByRole('button', { name: 'Add row' });
    expect(addRowButton.style.width).toBe('');
    expect(document.querySelector('[style*="row-resize"]')).not.toBeInTheDocument();

    // Add columns up to MAX_COLUMNS (4)
    const addColumnButton = screen.getByRole('button', { name: 'Add column' });
    await user.click(addColumnButton);
    expect(screen.getAllByRole('button', { name: 'Select component' })).toHaveLength(2);

    const removeColumnButtons = screen.getAllByRole('button', { name: 'Remove column' });
    expect(removeColumnButtons).toHaveLength(2);
    expect(removeColumnButtons[0].parentElement).toHaveStyle({ top: '12px', right: '12px' });
    expectToolbarStyle(removeColumnButtons[0].parentElement);
    expect(removeColumnButtons[0].parentElement).toHaveClass(
      'opacity-0',
      'group-hover/column:opacity-100',
    );

    const moveLeftButtons = screen.getAllByRole('button', { name: 'Move column left' });
    const moveRightButtons = screen.getAllByRole('button', { name: 'Move column right' });
    expect(moveLeftButtons[0]).toHaveAttribute('aria-disabled', 'true');
    expect(moveRightButtons[0]).not.toHaveAttribute('aria-disabled', 'true');
    expect(moveLeftButtons[1]).not.toHaveAttribute('aria-disabled', 'true');
    expect(moveRightButtons[1]).toHaveAttribute('aria-disabled', 'true');
    expect(moveLeftButtons[0].parentElement).toHaveStyle({ top: '12px', left: '12px' });
    expectToolbarStyle(moveLeftButtons[0].parentElement);

    await user.click(addColumnButton);
    await user.click(addColumnButton);
    expect(screen.getAllByRole('button', { name: 'Select component' })).toHaveLength(4);
    expect(addColumnButton).toBeDisabled();

    // Remove a column re-enables Add column
    await user.click(screen.getAllByRole('button', { name: 'Remove column' })[0]);
    expect(screen.getAllByRole('button', { name: 'Select component' })).toHaveLength(3);
    expect(addColumnButton).not.toBeDisabled();

    // Add a second row and verify it scrolls to the bottom
    const scrollIntoView = vi.fn();
    Element.prototype.scrollIntoView = scrollIntoView;
    await user.click(addRowButton);
    const removeRowButtons = screen.getAllByRole('button', { name: 'Remove row' });
    expect(removeRowButtons).toHaveLength(2);
    expect(removeRowButtons[0]).not.toHaveAttribute('aria-disabled', 'true');
    expect(removeRowButtons[1]).not.toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => {
      expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'end' });
    });

    const moveUpButtons = screen.getAllByRole('button', { name: 'Move row up' });
    const moveDownButtons = screen.getAllByRole('button', { name: 'Move row down' });
    expect(moveUpButtons[0]).toHaveAttribute('aria-disabled', 'true');
    expect(moveDownButtons[0]).not.toHaveAttribute('aria-disabled', 'true');
    expect(moveUpButtons[1]).not.toHaveAttribute('aria-disabled', 'true');
    expect(moveDownButtons[1]).toHaveAttribute('aria-disabled', 'true');

    // Remove second row disables Remove row on the last remaining row
    await user.click(screen.getAllByRole('button', { name: 'Remove row' })[1]);
    expect(screen.getAllByRole('button', { name: 'Remove row' })).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Remove row' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  test('initializes a single empty row with disabled remove button when board has no rows', async () => {
    const initialBoard: Partial<Board> = {
      type: BOARD_TYPES.website,
      parameters: {
        websiteId: 'w1',
      },
    };

    const { user } = render(<TestBoardEditor initialBoard={initialBoard} />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Select component' })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Remove row' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Move row up' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Move row down' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );

    // Initial row is stored in board parameters and supports column actions
    await user.click(screen.getByRole('button', { name: 'Add column' }));
    expect(screen.getAllByRole('button', { name: 'Select component' })).toHaveLength(2);
  });

  test('sanitizeBoardParameters ensures a default row only when ensureRow is enabled', () => {
    const emptyParams = { websiteId: 'w1' };
    expect(sanitizeBoardParameters(emptyParams)).toEqual(emptyParams);

    const ensured = sanitizeBoardParameters(emptyParams, { ensureRow: true });
    expect(ensured?.websiteId).toBe('w1');
    expect(ensured?.rows).toHaveLength(1);
    expect(ensured?.rows?.[0].columns).toHaveLength(1);
    expect(ensured?.rows?.[0].columns[0].component).toBeNull();

    const ensuredFromEmptyArray = sanitizeBoardParameters({ rows: [] }, { ensureRow: true });
    expect(ensuredFromEmptyArray?.rows).toHaveLength(1);
  });

  test('renders entity badges, shifts columns, clears component, and allows removing a column with a component', async () => {
    const initialBoard: Partial<Board> = {
      type: BOARD_TYPES.mixed,
      parameters: {
        rows: [
          {
            id: 'row-1',
            columns: [
              {
                id: 'col-1',
                component: {
                  type: 'TextBlock',
                  title: 'First',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w1',
                  props: { text: 'One' },
                },
              },
              {
                id: 'col-2',
                component: {
                  type: 'TextBlock',
                  title: 'Second',
                  entityType: BOARD_ENTITY_TYPES.website,
                  entityId: 'w2',
                  props: { text: 'Two' },
                },
              },
            ],
          },
        ],
      },
    };

    const { user } = render(<TestBoardEditor initialBoard={initialBoard} />);

    expect(screen.getAllByTestId('component-TextBlock').map(el => el.textContent)).toEqual([
      'First',
      'Second',
    ]);

    // Entity badge renders using a neutral Badge component across entities
    const firstBadge = screen.getByText('Site w1');
    const secondBadge = screen.getByText('Site w2');
    expect(firstBadge).toHaveAttribute('data-slot', 'badge');
    expect(secondBadge).toHaveAttribute('data-slot', 'badge');
    expect(firstBadge.className).toBe(secondBadge.className);

    // Column controls are anchored to the outer column container, not the inner component wrapper
    const firstMoveLeftGroup = screen.getAllByRole('button', { name: 'Move column left' })[0]
      .parentElement;
    const firstRemoveColumnGroup = screen.getAllByRole('button', { name: 'Remove column' })[0]
      .parentElement;
    const firstColumnContainer = firstMoveLeftGroup?.parentElement;
    expect(firstColumnContainer).toHaveClass('group/column');
    expect(firstColumnContainer).toHaveStyle({ '--zen-base-position': 'relative' });
    expect(firstRemoveColumnGroup?.parentElement).toBe(firstColumnContainer);

    // Centered bordered colored wrapper on hover stays inside the component container
    const editButtons = screen.getAllByRole('button', { name: 'Edit' });
    const wrapper = editButtons[0].parentElement;
    expectToolbarStyle(wrapper);
    expect(wrapper?.parentElement).toHaveStyle({ top: '50%', left: '50%' });
    expect(wrapper?.parentElement).toHaveClass('opacity-0', 'group-hover/column:opacity-100');
    expect(wrapper?.parentElement?.parentElement).not.toBe(firstColumnContainer);
    expect(wrapper?.parentElement?.parentElement?.parentElement).toBe(firstColumnContainer);

    // Shift first column right -> order swaps
    await user.click(screen.getAllByRole('button', { name: 'Move column right' })[0]);
    expect(screen.getAllByTestId('component-TextBlock').map(el => el.textContent)).toEqual([
      'Second',
      'First',
    ]);

    // Shift second column left -> order swaps back
    await user.click(screen.getAllByRole('button', { name: 'Move column left' })[1]);
    expect(screen.getAllByTestId('component-TextBlock').map(el => el.textContent)).toEqual([
      'First',
      'Second',
    ]);

    // Remove column works even when a component is on it
    const removeColumnButtons = screen.getAllByRole('button', { name: 'Remove column' });
    expect(removeColumnButtons).toHaveLength(2);
    await user.click(removeColumnButtons[0]);
    expect(screen.getAllByTestId('component-TextBlock').map(el => el.textContent)).toEqual([
      'Second',
    ]);
    expect(screen.queryByRole('button', { name: 'Remove column' })).not.toBeInTheDocument();

    // Removing the remaining component clears the slot without deleting the row
    await user.click(screen.getByRole('button', { name: 'Remove component' }));
    expect(screen.queryByTestId('component-TextBlock')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Select component' })).toBeInTheDocument();
  });
});
