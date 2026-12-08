import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { AttributionPage } from './AttributionPage';

let mockDateRange = {
  startDate: new Date('2026-07-01T00:00:00.000Z'),
  endDate: new Date('2026-07-31T23:59:59.999Z'),
};

let mockValues = [{ value: 'Sign up' }, { value: 'Purchase' }];

beforeEach(() => {
  mockDateRange = {
    startDate: new Date('2026-07-01T00:00:00.000Z'),
    endDate: new Date('2026-07-31T23:59:59.999Z'),
  };
  mockValues = [{ value: 'Sign up' }, { value: 'Purchase' }];
});

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  useDateRange: () => ({
    dateRange: mockDateRange,
  }),
  useTimezone: () => ({ timezone: 'UTC', toUtc: (date: Date) => date }),
  useWebsiteValuesQuery: () => ({
    data: mockValues,
    isLoading: false,
  }),
}));

vi.mock('@/components/input/WebsiteValueComboBox', () => ({
  WebsiteValueComboBox: ({
    label,
    value,
    onChange,
  }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
  }) => (
    <label>
      {label}
      <select
        aria-label={label}
        value={value}
        onChange={event => onChange(event.currentTarget.value)}
      >
        <option value="" />
        {value && !mockValues.some(item => item.value === value) && (
          <option value={value}>{value}</option>
        )}
        {mockValues.map(({ value }) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
    </label>
  ),
}));

vi.mock('@/app/(main)/websites/[websiteId]/WebsiteControls', () => ({
  WebsiteControls: () => <div>WebsiteControls</div>,
}));

vi.mock('./Attribution', () => ({
  Attribution: ({
    model,
    step,
    type,
    controls,
  }: {
    model: string;
    step: string;
    type: string;
    controls?: ReactNode;
  }) => (
    <div>
      {controls}
      <div data-test="attribution-result">{`${model}:${type}:${step}`}</div>
    </div>
  ),
}));

test('shows the attribution placeholder until a conversion step is selected', () => {
  render(<AttributionPage websiteId="website-1" />);

  expect(screen.getByText('Attribution')).toBeInTheDocument();
  expect(screen.queryByTestId('attribution-result')).not.toBeInTheDocument();
});

test('keeps the selected conversion step when the date range refreshes the value list', async () => {
  const { rerender, user } = render(<AttributionPage websiteId="website-1" />);

  await user.selectOptions(screen.getByLabelText('Conversion step'), 'Purchase');

  expect(screen.getByLabelText('Conversion step')).toHaveValue('Purchase');
  expect(screen.getByTestId('attribution-result')).toHaveTextContent('first-click:path:Purchase');

  mockDateRange = {
    startDate: new Date('2026-08-01T00:00:00.000Z'),
    endDate: new Date('2026-08-31T23:59:59.999Z'),
  };
  mockValues = [{ value: 'Sign up' }];

  rerender(<AttributionPage websiteId="website-1" />);

  expect(screen.getByLabelText('Conversion step')).toHaveValue('Purchase');
  expect(screen.getByTestId('attribution-result')).toHaveTextContent('first-click:path:Purchase');
});

test('switches attribution model via segmented control and clears step when type changes', async () => {
  const { user } = render(<AttributionPage websiteId="website-1" />);

  await user.selectOptions(screen.getByLabelText('Conversion step'), 'Purchase');
  expect(screen.getByTestId('attribution-result')).toHaveTextContent('first-click:path:Purchase');

  await user.click(screen.getByRole('button', { name: 'Last click' }));
  expect(screen.getByTestId('attribution-result')).toHaveTextContent('last-click:path:Purchase');

  await user.click(screen.getByRole('button', { name: 'Triggered event' }));
  expect(screen.getByLabelText('Conversion step')).toHaveValue('');
  expect(screen.queryByTestId('attribution-result')).not.toBeInTheDocument();
});
