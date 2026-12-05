import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import type { FunnelOverviewItem } from '@/components/hooks';
import { render } from '@/test/render';
import { FunnelsTable } from './FunnelsTable';

// Rows arrive with their stats from the funnel list endpoint, so the table makes no requests.
const funnels = [
  {
    id: 'funnel-1',
    name: 'Checkout',
    parameters: {
      window: 60,
      steps: [
        { type: 'path', value: '/pricing' },
        { type: 'path', value: '/cart' },
        { type: 'event', value: 'purchase' },
      ],
    },
    stats: [{ visitors: 1240 }, { visitors: 632 }, { visitors: 347 }],
    times: { total: 120, steps: [null, 60, 60] },
  },
] as FunnelOverviewItem[];

describe('FunnelsTable', () => {
  // Conversion is the last step against the first: 347 of 1240 is 28%.
  test('summarizes each funnel by its steps and end-to-end conversion', () => {
    render(<FunnelsTable websiteId="website-1" data={funnels} />, {
      route: '/websites/website-1/funnels',
    });

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('/pricing')).toBeInTheDocument();
    expect(screen.getByText('purchase')).toBeInTheDocument();
    expect(screen.getByTitle('/pricing → /cart → purchase')).toBeInTheDocument();
    expect(screen.getByText('347 / 1.24k')).toBeInTheDocument();
    expect(screen.getByText('28%')).toBeInTheDocument();
  });

  test('shows a dash for a funnel without stats', () => {
    render(<FunnelsTable websiteId="website-1" data={[{ ...funnels[0], stats: null }]} />, {
      route: '/websites/website-1/funnels',
    });

    expect(screen.getAllByText('-')).toHaveLength(2);
    expect(screen.queryByText('28%')).not.toBeInTheDocument();
  });

  test('links each funnel to its detail on the same page', () => {
    render(<FunnelsTable websiteId="website-1" data={funnels} />, {
      route: '/websites/website-1/funnels?date=7day',
    });

    expect(screen.getByRole('link', { name: 'Checkout' })).toHaveAttribute(
      'href',
      '/websites/website-1/funnels?date=7day&funnel=funnel-1',
    );
  });
});
