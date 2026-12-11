import { act } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { render } from '@/test/render';
import { WorldMap } from './WorldMap';

vi.mock('@/components/hooks', async importOriginal => {
  const actual = await importOriginal<typeof import('@/components/hooks')>();

  return {
    ...actual,
    useCountryNames: () => ({ countryNames: { US: 'United States' } }),
    useWebsiteMetricsQuery: () => ({ data: [{ x: 'US', y: 10 }] }),
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('WorldMap', () => {
  test('resizes the map SVG viewBox to match the container edge-to-edge on resize', () => {
    let resizeCallback: ResizeObserverCallback | undefined;

    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        resizeCallback = callback;
      }

      observe() {}
      unobserve() {}
      disconnect() {}
    }

    vi.stubGlobal('ResizeObserver', MockResizeObserver);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ type: 'FeatureCollection', features: [] }),
      }),
    );

    const { container } = render(<WorldMap websiteId="site-1" />);
    const svg = container.querySelector('svg.rsm-svg');

    expect(svg).toBeInTheDocument();
    expect(svg).toHaveStyle({ width: '100%', height: '100%' });

    act(() => {
      resizeCallback?.(
        [{ contentRect: { width: 360, height: 520 } } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    });

    expect(svg).toHaveAttribute('viewBox', '0 0 360 520');

    act(() => {
      resizeCallback?.(
        [{ contentRect: { width: 1100, height: 320 } } as ResizeObserverEntry],
        {} as ResizeObserver,
      );
    });

    expect(svg).toHaveAttribute('viewBox', '0 0 1100 320');
  });
});
