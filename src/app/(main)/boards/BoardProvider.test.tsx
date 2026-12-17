import { expect, test, vi } from 'vitest';
import { useBoard } from '@/components/hooks';
import { getTestRouter } from '@/test/navigation';
import { render, screen } from '@/test/render';
import { BoardProvider } from './BoardProvider';

// BoardProvider re-syncs whenever the query data changes identity, so the mock returns one object.
vi.mock('@/components/hooks/queries/useBoardQuery', () => {
  const result = {
    data: { id: 'def', type: 'website', parameters: { rows: [] } },
    isFetching: false,
    isLoading: false,
  };

  return { useBoardQuery: () => result };
});

function Switcher() {
  const { setEntityId } = useBoard();

  return (
    <button type="button" onClick={() => setEntityId('website-2')}>
      switch
    </button>
  );
}

test('switching websites keeps board filters but clears the segment and cohort, which belong to the old website', async () => {
  const { user } = render(
    <BoardProvider boardId="def">
      <Switcher />
    </BoardProvider>,
    { route: '/boards/def?websiteId=website-1&date=7day&segment=s1&cohort=c1' },
  );

  await user.click(screen.getByRole('button', { name: 'switch' }));

  expect(getTestRouter().replace).toHaveBeenCalledWith('/boards/def?websiteId=website-2&date=7day');
});
