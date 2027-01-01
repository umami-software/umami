import { act, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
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
  // Saved board settings reach this component, so it must not pass unknown props to the page
  test('ignores props it does not define', () => {
    const props = { as: 'iframe', srcDoc: '<p>saved</p>', title: 'saved' } as any;
    const { container } = render(<WorldMap websiteId="site-1" {...props} />);

    expect(container.querySelector('svg.rsm-svg')).toBeInTheDocument();
    expect(container.querySelector('iframe, [srcdoc], [title="saved"]')).toBeNull();
  });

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

  test('portals the hover tooltip to document.body so transformed ancestors do not offset it', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 'USA',
              properties: { name: 'United States' },
              geometry: {
                type: 'Polygon',
                coordinates: [
                  [
                    [-100, 30],
                    [-90, 30],
                    [-90, 40],
                    [-100, 40],
                    [-100, 30],
                  ],
                ],
              },
            },
          ],
        }),
      }),
    );

    const { container } = render(
      <div style={{ transform: 'translate(-50%, -50%)' }}>
        <WorldMap websiteId="site-1" />
      </div>,
    );

    const geography = await waitFor(() => {
      const path = container.querySelector('path.rsm-geography');
      if (!path) {
        throw new Error('Geography path not rendered');
      }
      return path;
    });

    fireEvent.mouseOver(geography);

    const tooltip = await screen.findByRole('tooltip');
    expect(tooltip).toHaveTextContent('United States: 10 visitors');
    expect(tooltip.parentElement).toBe(document.body);
    expect(container.contains(tooltip)).toBe(false);
  });
});
