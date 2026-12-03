import { screen } from '@testing-library/react';
import { describe, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { FunnelsTable } from './FunnelsTable';

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useFunnelQuery: () => ({
      data: [{ visitors: 1240 }, { visitors: 632 }, { visitors: 347 }],
      isLoading: false,
      error: null,
    }),
  };
});

const funnels = [
  {
    id: 'funnel-1',
    name: 'Checkout',
    parameters: {
      steps: [
        { type: 'path', value: '/pricing' },
        { type: 'path', value: '/cart' },
        { type: 'event', value: 'purchase' },
      ],
    },
  },
];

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
