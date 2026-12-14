import { expect, test, vi } from 'vitest';
import { createTestQueryClient, render, screen, userEvent, waitFor } from '@/test/render';
import { ReplayDeleteButton } from './ReplayDeleteButton';

const mutateAsync = vi.fn(async (_: unknown, { onSuccess }: { onSuccess: () => Promise<void> }) =>
  onSuccess(),
);

vi.mock('@/components/hooks', async () => {
  const actual = await vi.importActual<typeof import('@/components/hooks')>('@/components/hooks');

  return {
    ...actual,
    useDeleteQuery: () => ({ mutateAsync, isPending: false, error: null, touch: vi.fn() }),
  };
});

test('removes the cached recording after deleting a replay', async () => {
  const queryClient = createTestQueryClient();
  const deletedKey = ['replay', { websiteId: 'website-1', replayId: 'replay-1' }];
  const otherKey = ['replay', { websiteId: 'website-1', replayId: 'replay-2' }];
  const onDelete = vi.fn();

  queryClient.setQueryData(deletedKey, { events: [] });
  queryClient.setQueryData(otherKey, { events: [] });

  render(<ReplayDeleteButton websiteId="website-1" replayId="replay-1" onDelete={onDelete} />, {
    queryClient,
  });

  await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
  const buttons = await screen.findAllByRole('button', { name: 'Delete' });
  await userEvent.click(buttons[buttons.length - 1]);

  await waitFor(() => expect(onDelete).toHaveBeenCalled());
  expect(queryClient.getQueryData(deletedKey)).toBeUndefined();
  expect(queryClient.getQueryData(otherKey)).toBeDefined();
});
