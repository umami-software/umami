import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { useTrackingUrl } from './useTrackingUrl';

const { get, config } = vi.hoisted(() => ({
  get: vi.fn(),
  config: { pixelsUrl: 'https://default.example/p', linksUrl: 'https://links.example/q' },
}));

let client: QueryClient;

vi.mock('./useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('./useConfig', () => ({ useConfig: () => config }));

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  get.mockReset();
  config.pixelsUrl = 'https://default.example/p';
  config.linksUrl = 'https://links.example/q';
});

function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

describe.each([
  { type: 'pixel' as const, path: 'p', defaultUrl: 'https://default.example/p' },
  { type: 'link' as const, path: 'q', defaultUrl: 'https://links.example/q' },
])('$type URLs', ({ type, path, defaultUrl }) => {
  test('personal items retain their instance default without requesting a team', () => {
    const { result } = renderHook(() => useTrackingUrl(type), { wrapper: Wrapper });

    expect(result.current.getSlugUrl('example')).toBe(`${defaultUrl}/example`);
    expect(result.current.isLoading).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  test('falls back to the dashboard origin when its instance default is not configured', () => {
    config.pixelsUrl = '';
    config.linksUrl = '';
    const { result } = renderHook(() => useTrackingUrl(type), { wrapper: Wrapper });

    expect(result.current.getSlugUrl('example')).toBe(`${window.location.origin}/${path}/example`);
  });

  test('waits for the team before exposing its URL and preserves a custom path prefix', async () => {
    let resolve: (team: object) => void;
    get.mockReturnValue(
      new Promise(team => {
        resolve = team;
      }),
    );
    const { result } = renderHook(() => useTrackingUrl(type, 'team-a'), { wrapper: Wrapper });

    expect(result.current.getSlugUrl('example')).toBeUndefined();
    expect(result.current.isLoading).toBe(true);

    await act(async () => resolve({ id: 'team-a', publicUrl: 'https://brand.example/analytics' }));

    await waitFor(() => {
      expect(result.current.getSlugUrl('example')).toBe(
        `https://brand.example/analytics/${path}/example`,
      );
    });
  });

  test('a team without an override retains the feature-specific instance default', async () => {
    get.mockResolvedValue({ id: 'team-a', publicUrl: null });
    const { result } = renderHook(() => useTrackingUrl(type, 'team-a'), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.getSlugUrl('example')).toBe(`${defaultUrl}/example`);
    });
  });

  test('does not carry a previous team URL into a newly selected team', async () => {
    get.mockResolvedValueOnce({ id: 'team-a', publicUrl: 'https://a.example' });
    let resolve: (team: object) => void;
    get.mockReturnValueOnce(
      new Promise(team => {
        resolve = team;
      }),
    );
    const { result, rerender } = renderHook(({ teamId }) => useTrackingUrl(type, teamId), {
      initialProps: { teamId: 'team-a' },
      wrapper: Wrapper,
    });

    await waitFor(() =>
      expect(result.current.getSlugUrl('example')).toBe(`https://a.example/${path}/example`),
    );
    rerender({ teamId: 'team-b' });
    expect(result.current.getSlugUrl('example')).toBeUndefined();
    expect(result.current.isLoading).toBe(true);

    await act(async () => resolve({ id: 'team-b', publicUrl: 'https://b.example' }));
    await waitFor(() =>
      expect(result.current.getSlugUrl('example')).toBe(`https://b.example/${path}/example`),
    );
  });

  test('returns a load error instead of a potentially incorrect default URL', async () => {
    const error = new Error('Team could not be loaded.');
    get.mockRejectedValue(error);
    const { result } = renderHook(() => useTrackingUrl(type, 'team-a'), { wrapper: Wrapper });

    await waitFor(() => expect(result.current.error).toBe(error));
    expect(result.current.isLoading).toBe(false);
    expect(result.current.getSlugUrl('example')).toBeUndefined();
  });
});

test('links and pixels share one team base while retaining their own collector paths', async () => {
  get.mockResolvedValue({ id: 'team-a', publicUrl: 'https://brand.example/analytics' });
  const { result } = renderHook(
    () => ({
      pixel: useTrackingUrl('pixel', 'team-a'),
      link: useTrackingUrl('link', 'team-a'),
    }),
    { wrapper: Wrapper },
  );

  await waitFor(() => {
    expect(result.current.pixel.getSlugUrl('pixel-slug')).toBe(
      'https://brand.example/analytics/p/pixel-slug',
    );
    expect(result.current.link.getSlugUrl('link-slug')).toBe(
      'https://brand.example/analytics/q/link-slug',
    );
  });
  expect(get).toHaveBeenCalledOnce();
});

test('feature overrides keep independent full bases instead of appending collector paths', async () => {
  get.mockResolvedValue({
    id: 'team-a',
    publicUrl: 'https://analytics.example',
    linksUrl: 'https://example.com',
    pixelsUrl: 'https://pixel.example.com/p',
  });
  const { result } = renderHook(
    () => ({ pixel: useTrackingUrl('pixel', 'team-a'), link: useTrackingUrl('link', 'team-a') }),
    { wrapper: Wrapper },
  );

  await waitFor(() => {
    expect(result.current.link.getSlugUrl('summer')).toBe('https://example.com/summer');
    expect(result.current.pixel.getSlugUrl('newsletter')).toBe(
      'https://pixel.example.com/p/newsletter',
    );
  });
  expect(get).toHaveBeenCalledOnce();
});

test.each([
  { field: 'linksUrl', type: 'link' as const, other: 'pixel' as const, otherPath: 'p' },
  { field: 'pixelsUrl', type: 'pixel' as const, other: 'link' as const, otherPath: 'q' },
])('$field overrides only its own feature', async ({ field, type, other, otherPath }) => {
  get.mockResolvedValue({
    id: 'team-a',
    publicUrl: 'https://analytics.example',
    [field]: 'https://feature.example/custom',
  });
  const { result } = renderHook(
    () => ({ selected: useTrackingUrl(type, 'team-a'), other: useTrackingUrl(other, 'team-a') }),
    { wrapper: Wrapper },
  );

  await waitFor(() => {
    expect(result.current.selected.getSlugUrl('campaign')).toBe(
      'https://feature.example/custom/campaign',
    );
    expect(result.current.other.getSlugUrl('campaign')).toBe(
      `https://analytics.example/${otherPath}/campaign`,
    );
  });
});

test('changing teams hides feature overrides until the next team resolves', async () => {
  get.mockResolvedValueOnce({
    id: 'team-a',
    linksUrl: 'https://a.example',
    pixelsUrl: 'https://pixel-a.example/p',
  });
  let resolve!: (team: object) => void;
  get.mockReturnValueOnce(
    new Promise(team => {
      resolve = team;
    }),
  );
  const { result, rerender } = renderHook(
    ({ teamId }) => ({
      link: useTrackingUrl('link', teamId),
      pixel: useTrackingUrl('pixel', teamId),
    }),
    { initialProps: { teamId: 'team-a' }, wrapper: Wrapper },
  );

  await waitFor(() =>
    expect(result.current.link.getSlugUrl('campaign')).toBe('https://a.example/campaign'),
  );
  rerender({ teamId: 'team-b' });
  expect(result.current.link.getSlugUrl('campaign')).toBeUndefined();
  expect(result.current.pixel.getSlugUrl('campaign')).toBeUndefined();
  await act(async () =>
    resolve({
      id: 'team-b',
      linksUrl: 'https://b.example/go',
      pixelsUrl: 'https://pixel-b.example',
    }),
  );
  await waitFor(() => {
    expect(result.current.link.getSlugUrl('campaign')).toBe('https://b.example/go/campaign');
    expect(result.current.pixel.getSlugUrl('campaign')).toBe('https://pixel-b.example/campaign');
  });
});
