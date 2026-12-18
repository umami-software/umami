import { fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FieldFilters } from './FieldFilters';

vi.mock('@/components/hooks', () => ({
  useMessages: () => ({
    t: (value: string) => value,
    labels: new Proxy({}, { get: (_, key) => String(key) }),
    messages: new Proxy({}, { get: (_, key) => String(key) }),
  }),
  useFields: () => ({ fields: [], groupLabels: [] }),
  useMobile: () => ({ isMobile: false }),
}));

vi.mock('@/components/common/Empty', () => ({
  Empty: ({ message }: { message: string }) => <div>{message}</div>,
}));

vi.mock('@/components/common/FilterRecord', () => ({
  FilterRecord: ({ name, onSelect }: any) => (
    <>
      {['eq', 'neq', 'c', 're'].map(operator => (
        <button key={operator} onClick={() => onSelect(name, operator)}>
          {operator}
        </button>
      ))}
    </>
  ),
}));

// Segments saved through the API, or by older versions, can have no `filters` array, and the
// segment edit form passes that straight through. This used to throw "reading 'map'".
test('renders the empty state when a saved segment has no filters', () => {
  render(<FieldFilters websiteId="website-1" />);

  expect(screen.getByText('nothingSelected')).toBeInTheDocument();
});

// "Is" holds a list with escaped commas, "Contains" plain text. Without a conversion, a switch
// would search for the backslash or split the text into two values (#4926).
test.each([
  ['eq', 'c', 'Shoes\\, Bags', 'Shoes, Bags'],
  ['c', 'eq', 'Shoes, Bags', 'Shoes\\, Bags'],
  ['eq', 'neq', 'Shoes\\, Bags,Home', 'Shoes\\, Bags,Home'],
  ['c', 're', 'a\\,b', 'a\\,b'],
])('keeps the value when switching from %s to %s', (from, to, value, expected) => {
  const onChange = vi.fn();

  render(<FieldFilters value={[{ name: 'title', operator: from, value }]} onChange={onChange} />);
  fireEvent.click(screen.getByText(to));

  expect(onChange).toHaveBeenCalledWith([{ name: 'title', operator: to, value: expected }]);
});
