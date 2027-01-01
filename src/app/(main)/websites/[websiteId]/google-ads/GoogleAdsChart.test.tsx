import { fireEvent } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import type { GoogleAdsRow } from '@/components/hooks';
import { render, screen } from '@/test/render';
import { GoogleAdsChart } from './GoogleAdsChart';

const capturedProps = vi.hoisted(() => ({ current: null as any }));

vi.mock('@umami/react-zen', async importOriginal => ({
  ...(await importOriginal<typeof import('@umami/react-zen')>()),
  ChartContainer: ({ config }: { config: Record<string, unknown> }) => {
    capturedProps.current = { config };
    return null;
  },
}));

function row(overrides: Partial<GoogleAdsRow> = {}): GoogleAdsRow {
  return {
    key: '2026-01-01',
    name: '',
    parent: null,
    parentKey: null,
    matchType: null,
    status: null,
    type: null,
    cost: 0,
    clicks: 0,
    impressions: 0,
    conversions: 0,
    conversionsValue: 0,
    allConversions: 0,
    allConversionsValue: 0,
    ...overrides,
  };
}

const MIN_DATE = new Date('2026-01-01T00:00:00');
const MAX_DATE = new Date('2026-01-02T23:59:59');

describe('GoogleAdsChart', () => {
  test('renders one legend series per non-zero conversion action and supports Ctrl-click soloing', () => {
    const seriesRows: GoogleAdsRow[] = [
      row({
        key: '2026-01-01',
        name: 'Purchase',
        parentKey: 'customers/1/conversionActions/2',
        conversions: 3,
        conversionsValue: 30,
      }),
      row({
        key: '2026-01-01',
        name: 'Website visit',
        parentKey: 'customers/1/conversionActions/1',
        conversions: 200,
        conversionsValue: 200,
      }),
      row({
        key: '2026-01-02',
        name: 'Secondary only',
        parentKey: 'customers/1/conversionActions/3',
        conversions: 0,
        allConversions: 12,
      }),
    ];

    render(
      <GoogleAdsChart
        rows={[row({ key: '2026-01-01', conversions: 203 })]}
        seriesRows={seriesRows}
        metric="conversions"
        currency="USD"
        minDate={MIN_DATE}
        maxDate={MAX_DATE}
        unit="day"
      />,
    );

    // Secondary action with zero primary conversions is excluded.
    expect(screen.queryByText('Secondary only')).not.toBeInTheDocument();

    const visitLabel = screen.getByText('Website visit');
    const purchaseLabel = screen.getByText('Purchase');
    expect(visitLabel).toBeInTheDocument();
    expect(purchaseLabel).toBeInTheDocument();

    // Ctrl-clicking Purchase solos it and mutes Website visit in the legend.
    fireEvent.click(purchaseLabel, { ctrlKey: true });
    expect(visitLabel.style.getPropertyValue('--zen-base-color')).toBe('var(--text-muted)');
    expect(purchaseLabel.style.getPropertyValue('--zen-base-color')).not.toBe('var(--text-muted)');

    // Ctrl-clicking Purchase again restores both.
    fireEvent.click(purchaseLabel, { ctrlKey: true });
    expect(visitLabel.style.getPropertyValue('--zen-base-color')).not.toBe('var(--text-muted)');
    expect(purchaseLabel.style.getPropertyValue('--zen-base-color')).not.toBe('var(--text-muted)');
  });

  test('falls back to the total metric series when seriesRows has no non-zero values', () => {
    render(
      <GoogleAdsChart
        rows={[row({ key: '2026-01-01', conversions: 0 })]}
        seriesRows={[
          row({
            key: '2026-01-01',
            name: 'Secondary only',
            conversions: 0,
            allConversions: 5,
          }),
        ]}
        metric="conversions"
        currency="USD"
        minDate={MIN_DATE}
        maxDate={MAX_DATE}
        unit="day"
      />,
    );

    expect(screen.queryByText('Secondary only')).not.toBeInTheDocument();
    expect(screen.getByText('Conversions')).toBeInTheDocument();
  });
});
