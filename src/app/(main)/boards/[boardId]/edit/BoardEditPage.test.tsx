import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BoardEditPage } from './BoardEditPage';

const mockBoard = {
  id: 'board-1',
  name: 'Executive overview',
  description: 'Weekly KPIs',
  type: 'mixed',
  parameters: {},
};

const mockShares = [{ id: 'share-1', name: 'Public board', slug: 'board-share' }];

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useConfig: () => ({ cloudMode: false }),
    useBoardQuery: () => ({ data: mockBoard, isLoading: false, isFetching: false }),
    useBoardSharesQuery: () => ({
      data: { data: mockShares },
      error: null,
      isLoading: false,
    }),
    useUpdateQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
      touch: vi.fn(),
      toast: vi.fn(),
    }),
    useDeleteQuery: () => ({
      mutateAsync: vi.fn(),
      error: null,
      isPending: false,
    }),
  };
});

describe('BoardEditPage', () => {
  test('renders section headers, card with footer, outline save button disabled until dirty, and share DataTable', async () => {
    const { container, user } = render(<BoardEditPage boardId="board-1" />, {
      route: '/boards/board-1/edit',
    });

    for (const heading of ['Details', 'Share']) {
      expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
    }

    expect(container.querySelectorAll('[data-slot="card"]')).toHaveLength(1);
    expect(
      container.querySelectorAll('[data-slot="card"] > [data-slot="card-footer"]:last-child'),
    ).toHaveLength(1);

    const saveButton = screen.getByRole('button', { name: 'Save' });
    expect(saveButton.closest('[data-slot="card-footer"]')).not.toBeNull();
    expect(saveButton).toHaveClass('zen-button--variant-outline');
    expect(saveButton).not.toHaveClass('zen-button--variant-default');
    expect(saveButton).toBeDisabled();

    const nameInput = screen.getByLabelText('Name');
    await user.type(nameInput, ' updated');
    expect(saveButton).toBeEnabled();

    await user.clear(nameInput);
    await user.type(nameInput, 'Executive overview');
    expect(saveButton).toBeDisabled();

    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('data-slot', 'data-table');
    expect(screen.getByText('Public board')).toBeInTheDocument();
  });
});
