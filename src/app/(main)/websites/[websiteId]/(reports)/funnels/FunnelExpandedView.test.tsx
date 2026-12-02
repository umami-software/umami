import { screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { getTestRouter } from '@/test/navigation';
import { render } from '@/test/render';
import { FunnelModal } from './FunnelExpandedView';

// The funnel the modal shows, set by each test before it renders.
const stats = vi.hoisted(() => ({ data: [] as unknown[] }));

vi.mock('@/components/charts/Chart', () => ({ Chart: () => null }));

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useFunnelDefinitionQuery: (_websiteId: string, id: string) => ({
      data:
        id === 'deleted'
          ? undefined
          : { id, name: id, type: 'funnel', websiteId: 'website-1', parameters: { steps: [] } },
      isLoading: false,
    }),
    useFunnelQuery: () => ({ data: stats.data, isLoading: false, error: null }),
    useFunnelTimesQuery: () => ({ data: { total: 104, steps: [null, 19, 71, 300] } }),
    useFunnelChartQuery: () => ({ data: [], isLoading: false, error: null }),
    useFunnelBreakdownQuery: () => ({
      data: [{ name: 'mobile', visitors: [1000, 500, 300, 100] }],
      isLoading: false,
      error: null,
    }),
  };
});

const funnel = (counts: number[]): FunnelResult[] =>
  counts.map((visitors, i) => {
    const previous = i > 0 ? counts[i - 1] : 0;

    return {
      type: 'path',
      value: `/step-${i + 1}`,
      visitors,
      previous,
      dropped: previous > 0 ? previous - visitors : 0,
      dropoff: 1 - visitors / previous,
      remaining: visitors / counts[0],
    };
  });

// 1240 -> 893 loses 347 (28%), 893 -> 632 loses 261 (29%), 632 -> 347 loses 285 (45%).
const data = funnel([1240, 893, 632, 347]);

const renderFunnel = (name: string, steps: FunnelResult[]) => {
  stats.data = steps;

  return render(<FunnelModal websiteId="website-1" />, {
    route: `/websites/website-1/funnels?date=7day&funnel=${name}`,
  });
};

describe('FunnelModal', () => {
  // Every step is measured against the first, with no toggle to switch to the previous step.
  test('opens the funnel named in the URL on its steps, as a share of the first step', async () => {
    const { user } = renderFunnel('Checkout', data);

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });

    expect(within(dialog).getByRole('tab', { name: 'Steps' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    expect(
      within(within(dialog).getByRole('tabpanel', { name: 'Steps' }))
        .getAllByText(/^\d+%$/)
        .map(el => el.textContent),
    ).toEqual(['100%', '72%', '51%', '28%']);
    expect(within(dialog).queryByText('From previous step')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Biggest drop-off')).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Close' }));

    // Closing keeps the rest of the URL, such as the date range.
    expect(getTestRouter().replace).toHaveBeenCalledWith('/websites/website-1/funnels?date=7day', {
      scroll: false,
    });
  });

  // A link to a deleted funnel must explain itself rather than show an empty dialog.
  test('shows a deleted funnel as unavailable', async () => {
    renderFunnel('deleted', data);

    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).getByText('Funnel unavailable')).toBeInTheDocument();
  });

  // Step times sit between the steps they connect.
  test('shows the time between steps', async () => {
    renderFunnel('Checkout', data);

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });
    const steps = within(within(dialog).getByRole('tabpanel', { name: 'Steps' }));

    expect(steps.getByText('19s')).toBeInTheDocument();
    expect(steps.getByText('1m 11s')).toBeInTheDocument();
    expect(steps.getByText('5m')).toBeInTheDocument();
  });

  test('puts conversion over time and the breakdown after the steps', async () => {
    const { user } = renderFunnel('Checkout', data);

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });

    expect(
      within(dialog)
        .getAllByRole('tab')
        .map(tab => tab.textContent),
    ).toEqual(['Steps', 'Conversion over time', 'Breakdown']);

    await user.click(within(dialog).getByRole('tab', { name: 'Breakdown' }));

    // mobile: 1000 -> 500 -> 300 -> 100, each measured against the 100% first step.
    expect(
      within(within(dialog).getByRole('tabpanel', { name: 'Breakdown' }))
        .getAllByText(/^\d+%$/)
        .map(el => el.textContent),
    ).toEqual(['100%', '50%', '30%', '10%', '10%']);
  });

  // 82 of 16,000 must not read as 1% or 0%, the same as the normal funnel view.
  test('keeps one decimal for conversion below 1%', async () => {
    renderFunnel('Signup', funnel([16000, 82]));

    const dialog = await screen.findByRole('dialog', { name: 'Signup' });

    expect(within(dialog).getAllByText('0.5%').length).toBeGreaterThan(0);
  });
});
