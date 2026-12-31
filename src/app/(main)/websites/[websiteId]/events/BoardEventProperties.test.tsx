import { within } from '@testing-library/react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { BoardEventProperties } from './BoardEventProperties';

const mocks = vi.hoisted(() => ({ query: null as any }));

vi.mock('@/components/hooks', async importOriginal => ({
  ...(await importOriginal<typeof import('@/components/hooks')>()),
  usePropertyValuesQuery: () => mocks.query,
}));

vi.mock('@/components/charts/PieChart', () => ({
  PieChart: ({ chartData }: { chartData?: { labels?: string[] } }) => (
    <div data-test="mock-pie-chart">{chartData?.labels?.join(', ')}</div>
  ),
}));

beforeEach(() => {
  mocks.query = { data: undefined, error: null, isLoading: false, isFetching: false };
});

describe('BoardEventProperties', () => {
  test('renders a framed empty state before an event and property are chosen', () => {
    const { container } = render(<BoardEventProperties websiteId="site-1" />);

    expect(screen.getByText('Select an event')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="panel"]')).toBeInTheDocument();
  });

  test('renders property values in a DataTable alongside a Panel-wrapped PieChart', () => {
    mocks.query = {
      data: [
        { value: 'Pro plan', total: 400, grandTotal: 1000 },
        { value: 'Starter', total: 200, grandTotal: 1000 },
      ],
      error: null,
      isLoading: false,
      isFetching: false,
    };

    const { container } = render(
      <BoardEventProperties websiteId="site-1" eventName="signup" propertyName="plan" limit={10} />,
    );

    const table = container.querySelector('[data-slot="table-container"]') as HTMLElement;
    expect(table).toBeInTheDocument();
    expect(table.parentElement?.closest('[data-slot="panel"]')).toBeNull();
    expect(within(table).getByText('plan')).toBeInTheDocument();
    expect(within(table).getByText('Pro plan')).toBeInTheDocument();
    expect(within(table).getByText('40%')).toBeInTheDocument();
    expect(within(table).getByText('400')).toBeInTheDocument();

    const chart = screen.getByTestId('mock-pie-chart');
    expect(chart).toHaveTextContent('Pro plan, Starter, Other');
    expect(chart.closest('[data-slot="panel"]')).toBeInTheDocument();
  });
});
