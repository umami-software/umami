import { screen, within } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { FunnelResult } from '@/queries/sql/funnels/getFunnel';
import { getTestRouter } from '@/test/navigation';
import { render } from '@/test/render';
import { FunnelModal, getBottleneckIndex } from './FunnelExpandedView';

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

describe('getBottleneckIndex', () => {
  // A step that loses fewer visitors but a larger share of them is the bottleneck.
  test('picks the largest drop-off by share, not by visitor count', () => {
    expect(getBottleneckIndex(data)).toBe(3);
  });

  test('reports no bottleneck when no step loses visitors', () => {
    expect(getBottleneckIndex(funnel([100, 100, 100]))).toBe(-1);
  });

  test('ignores steps after an empty step, where drop-off is undefined', () => {
    expect(getBottleneckIndex(funnel([100, 0, 0]))).toBe(1);
  });
});

const renderFunnel = (name: string, steps: FunnelResult[]) => {
  stats.data = steps;

  return render(<FunnelModal websiteId="website-1" />, {
    route: `/websites/website-1/funnels?date=7day&funnel=${name}`,
  });
};

describe('FunnelModal', () => {
  test('opens the funnel named in the URL, which switches between % of first and % of previous step', async () => {
    const { user } = renderFunnel('Checkout', data);

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });
    const percents = () =>
      within(dialog)
        .getAllByText(/^\d+%$/)
        .map(el => el.textContent);

    expect(within(dialog).getByText('Biggest drop-off')).toBeInTheDocument();
    expect(percents()).toEqual(expect.arrayContaining(['100%', '72%', '51%', '28%']));

    await user.click(within(dialog).getByText('From previous step'));

    expect(percents()).toEqual(expect.arrayContaining(['100%', '72%', '71%', '55%']));
    expect(percents()).not.toContain('51%');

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

  // Step times sit between the steps they connect, and the breakdown follows the percent mode.
  test('shows time between steps and a breakdown that follows the percent mode', async () => {
    const { user } = renderFunnel('Checkout', data);

    const dialog = await screen.findByRole('dialog', { name: 'Checkout' });

    expect(within(dialog).getByText('19s')).toBeInTheDocument();
    expect(within(dialog).getByText('1m 11s')).toBeInTheDocument();
    expect(within(dialog).getByText('5m')).toBeInTheDocument();

    // Conversion over time is the default tab; the breakdown is one click away.
    expect(within(dialog).getByRole('tab', { name: 'Conversion over time' })).toHaveAttribute(
      'aria-selected',
      'true',
    );

    await user.click(within(dialog).getByRole('tab', { name: 'Breakdown' }));

    const table = () => within(dialog).getByRole('tabpanel', { name: 'Breakdown' });

    // mobile: 1000 -> 500 -> 300 -> 100, measured against the 100% first step.
    expect(
      within(table())
        .getAllByText(/^\d+%$/)
        .map(el => el.textContent),
    ).toEqual(['100%', '50%', '30%', '10%', '10%']);

    await user.click(within(dialog).getByText('From previous step'));

    // 500 of 1000, 300 of 500, 100 of 300; overall conversion stays 10%.
    expect(
      within(table())
        .getAllByText(/^\d+%$/)
        .map(el => el.textContent),
    ).toEqual(['100%', '50%', '60%', '33%', '10%']);
  });

  // Two steps make both percent modes equal and the bottleneck trivial.
  test('hides the percent toggle and bottleneck for a two-step funnel', async () => {
    renderFunnel('Signup', funnel([1240, 893]));

    const dialog = await screen.findByRole('dialog', { name: 'Signup' });

    expect(within(dialog).getAllByText('72%').length).toBeGreaterThan(0);
    expect(within(dialog).queryByText('From previous step')).not.toBeInTheDocument();
    expect(within(dialog).queryByText('Biggest drop-off')).not.toBeInTheDocument();
  });

  // 82 of 16,000 must not read as 1% or 0%, the same as the normal funnel view.
  test('keeps one decimal for conversion below 1%', async () => {
    renderFunnel('Signup', funnel([16000, 82]));

    const dialog = await screen.findByRole('dialog', { name: 'Signup' });

    expect(within(dialog).getAllByText('0.5%').length).toBeGreaterThan(0);
  });
});
