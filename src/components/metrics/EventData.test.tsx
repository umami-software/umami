import { expect, test, vi } from 'vitest';
import { DATA_TYPE } from '@/lib/constants';
import { render, screen } from '@/test/render';
import { EventData } from './EventData';

const mocks = vi.hoisted(() => ({ data: [] as any[] }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useEventDataQuery: () => ({ data: mocks.data, isLoading: false, error: null }),
}));

function renderColumnCount(propertyCount: number) {
  mocks.data = Array.from({ length: propertyCount }, (_, index) => ({
    dataKey: `property-${index + 1}`,
    dataType: DATA_TYPE.string,
    stringValue: `value-${index + 1}`,
  }));

  const { container } = render(<EventData websiteId="site-1" eventId="event-1" />);

  expect(screen.getAllByText(/^property-/)).toHaveLength(propertyCount);

  return container
    .querySelector<HTMLElement>('[style*="--column-count"]')
    ?.style.getPropertyValue('--column-count');
}

test.each([
  [1, '1'],
  [8, '1'],
  [9, '2'],
  [22, '3'],
  [60, '3'],
])('lists %i properties in up to %s columns', (propertyCount, columnCount) => {
  expect(renderColumnCount(propertyCount)).toBe(columnCount);
});
