import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BoardEditForm } from './BoardEditForm';

const mutateAsync = vi.fn();

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useBoardQuery: () => ({ data: undefined, isLoading: false, isFetching: false }),
    useUpdateQuery: () => ({
      mutateAsync,
      error: null,
      isPending: false,
      touch: vi.fn(),
      toast: vi.fn(),
    }),
  };
});

describe('BoardEditForm', () => {
  test('creates a website board using Data source without requiring a specific website upfront', async () => {
    mutateAsync.mockReset();
    mutateAsync.mockResolvedValue({ id: 'board-1', name: 'Marketing', type: 'website' });
    const onSave = vi.fn();
    const onClose = vi.fn();

    const { user } = render(<BoardEditForm onSave={onSave} onClose={onClose} />);

    expect(screen.getByText('Data source')).toBeInTheDocument();
    expect(screen.queryByText('Board type')).not.toBeInTheDocument();
    expect(screen.queryByText('Select website')).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Name'), 'Marketing');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(mutateAsync).toHaveBeenCalledWith({
      name: 'Marketing',
      description: '',
      type: 'website',
    });
    expect(onSave).toHaveBeenCalledWith({ id: 'board-1', name: 'Marketing', type: 'website' });
    expect(onClose).toHaveBeenCalled();
  });
});
