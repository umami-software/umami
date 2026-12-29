import { describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { PixelEditPage } from './PixelEditPage';

const mockPixel = {
  id: 'pixel-1',
  name: 'Newsletter pixel',
  slug: 'px1234567',
};

const mockShares = [{ id: 'share-1', name: 'Public pixel', slug: 'pixel-share' }];

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useConfig: () => ({ cloudMode: false, pixelsUrl: 'http://localhost:3000/p' }),
    usePixelQuery: () => ({ data: mockPixel, isLoading: false, isFetching: false }),
    usePixelSharesQuery: () => ({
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

vi.mock('@/components/hooks/queries/useUpdateQuery', () => ({
  useUpdateQuery: () => ({
    mutateAsync: vi.fn(),
    error: null,
    isPending: false,
    touch: vi.fn(),
    toast: vi.fn(),
  }),
}));

vi.mock('@/components/hooks/queries/usePixelQuery', () => ({
  usePixelQuery: () => ({ data: mockPixel, isLoading: false, isFetching: false }),
}));

describe('PixelEditPage', () => {
  test('renders section headers, card with footer, outline save button disabled until dirty, and share DataTable', async () => {
    const { container, user } = render(<PixelEditPage pixelId="pixel-1" />, {
      route: '/pixels/pixel-1/edit',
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
    await user.type(nameInput, 'Newsletter pixel');
    expect(saveButton).toBeDisabled();

    const table = screen.getByRole('table');
    expect(table).toHaveAttribute('data-slot', 'data-table');
    expect(screen.getByText('Public pixel')).toBeInTheDocument();
  });
});
