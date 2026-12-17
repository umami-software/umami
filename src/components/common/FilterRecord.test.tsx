import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { expect, test, vi } from 'vitest';
import { FilterRecord } from './FilterRecord';

vi.mock('@umami/react-zen', () => ({
  Button: ({ children }: { children: ReactNode }) => <button>{children}</button>,
  Column: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Grid: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  Icon: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  Label: ({ children }: { children: ReactNode }) => <label>{children}</label>,
  SearchSelect: ({ value, onValueChange }: any) => (
    <button data-test="search-select" onClick={() => onValueChange([...value, 'Bags, Hats'])}>
      {JSON.stringify(value)}
    </button>
  ),
  Select: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectContent: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectGroup: ({ children }: { children: ReactNode }) => <>{children}</>,
  SelectItem: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectTrigger: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  SelectValue: () => null,
  TextField: ({ value }: { value: string }) => (
    <input aria-label="Filter value" value={value} readOnly />
  ),
}));

vi.mock('@/components/hooks', () => ({
  useFilters: () => ({ fields: [], operators: [] }),
  useFormat: () => ({ formatValue: (value: string) => value }),
  useMessages: () => ({ t: (key: string) => key, labels: {}, messages: {} }),
  useWebsiteValuesQuery: () => ({ data: [], isLoading: false }),
}));
vi.mock('@/components/icons', () => ({ X: () => null }));

test('keeps commas in regex filter values', () => {
  const value = '^[a-zA-Z0-9]{21,22}$';

  render(
    <FilterRecord
      type="path"
      startDate={new Date('2026-08-01')}
      endDate={new Date('2026-08-02')}
      name="path"
      operator="re"
      value={value}
    />,
  );

  expect(screen.getByLabelText('Filter value')).toHaveValue(value);
});

test('keeps commas when changing to a search operator', () => {
  const value = '^[a-zA-Z0-9]{21,22}$';
  const props = {
    type: 'path',
    startDate: new Date('2026-08-01'),
    endDate: new Date('2026-08-02'),
    name: 'path',
    value,
  };
  const { rerender } = render(<FilterRecord {...props} operator="eq" />);

  rerender(<FilterRecord {...props} operator="re" />);

  expect(screen.getByLabelText('Filter value')).toHaveValue(value);
});

// Both values hold a comma: each must stay one value in the picker and in what it saves (#4926).
test('keeps values that contain a comma whole', () => {
  const onChange = vi.fn();

  render(
    <FilterRecord
      type="title"
      startDate={new Date('2026-08-01')}
      endDate={new Date('2026-08-02')}
      name="title"
      operator="eq"
      value={'Shoes\\, Socks'}
      onChange={onChange}
    />,
  );

  const picker = screen.getByText('["Shoes, Socks"]');
  fireEvent.click(picker);

  expect(onChange).toHaveBeenCalledWith('title', 'Shoes\\, Socks,Bags\\, Hats');
});
