import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { usePublicUrl } from './usePublicUrl';

const { get, config, share } = vi.hoisted(() => ({
  get: vi.fn(),
  config: { cloudMode: false, trackerScriptName: 'script.js' },
  share: { value: null as object | null },
}));

vi.mock('./useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('./useConfig', () => ({ useConfig: () => config }));
vi.mock('./context/useShare', () => ({ useShare: () => share.value }));

let client: QueryClient;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  get.mockReset();
  config.cloudMode = false;
  config.trackerScriptName = 'script.js';
  share.value = null;
});

afterEach(() => vi.unstubAllEnvs());

function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('personal resources use the existing origin and base path without looking up a team', () => {
  vi.stubEnv('basePath', '/analytics');
  const { result } = renderHook(() => usePublicUrl(), { wrapper: Wrapper });

  expect(result.current.baseUrl).toBe(`${window.location.origin}/analytics`);
  expect(result.current.trackerUrl).toBe(`${window.location.origin}/analytics/script.js`);
  expect(result.current.recorderUrl).toBe(`${window.location.origin}/analytics/recorder.js`);
  expect(result.current.getShareUrl('report')).toBe(
    `${window.location.origin}/analytics/share/report`,
  );
  expect(get).not.toHaveBeenCalled();
});

test('all public URLs wait for the owning team and then use its shared base', async () => {
  let resolve: (team: object) => void;
  get.mockReturnValue(
    new Promise(team => {
      resolve = team;
    }),
  );
  const { result } = renderHook(() => usePublicUrl('team-a'), { wrapper: Wrapper });

  expect(result.current.isLoading).toBe(true);
  expect(result.current.trackerUrl).toBeUndefined();
  expect(result.current.recorderUrl).toBeUndefined();
  expect(result.current.getShareUrl('report')).toBeUndefined();

  await act(async () => resolve({ id: 'team-a', publicUrl: 'https://brand.example/analytics' }));
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.trackerUrl).toBe('https://brand.example/analytics/script.js');
  expect(result.current.recorderUrl).toBe('https://brand.example/analytics/recorder.js');
  expect(result.current.getShareUrl('report')).toBe('https://brand.example/analytics/share/report');
  expect(result.current.getUrl('/q/link')).toBe('https://brand.example/analytics/q/link');
});

test('changing teams hides the previous public scripts and share URL until the new team resolves', async () => {
  get.mockResolvedValueOnce({ id: 'team-a', publicUrl: 'https://a.example' });
  let resolve: (team: object) => void;
  get.mockReturnValueOnce(
    new Promise(team => {
      resolve = team;
    }),
  );
  const { result, rerender } = renderHook(({ teamId }) => usePublicUrl(teamId), {
    initialProps: { teamId: 'team-a' },
    wrapper: Wrapper,
  });
  await waitFor(() => expect(result.current.trackerUrl).toBe('https://a.example/script.js'));
  rerender({ teamId: 'team-b' });
  expect(result.current.trackerUrl).toBeUndefined();
  expect(result.current.recorderUrl).toBeUndefined();
  expect(result.current.getShareUrl('report')).toBeUndefined();
  await act(async () => resolve({ id: 'team-b', publicUrl: 'https://b.example' }));
  await waitFor(() =>
    expect(result.current.getShareUrl('report')).toBe('https://b.example/share/report'),
  );
});

test('a failed team lookup exposes no possibly incorrect script or share URL', async () => {
  const error = new Error('Team lookup failed');
  get.mockRejectedValue(error);
  const { result } = renderHook(() => usePublicUrl('team-a'), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.error).toBe(error));
  expect(result.current.trackerUrl).toBeUndefined();
  expect(result.current.recorderUrl).toBeUndefined();
  expect(result.current.getShareUrl('report')).toBeUndefined();
  expect(result.current.isLoading).toBe(false);
});

test('an unset preference preserves the configured tracker host and aligns its recorder', async () => {
  config.trackerScriptName = 'https://tracker.example/assets/metrics.js';
  get.mockResolvedValue({ id: 'team-a', publicUrl: null });
  const { result } = renderHook(() => usePublicUrl('team-a'), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.publicUrl).toBeNull();
  expect(result.current.trackerUrl).toBe('https://tracker.example/assets/metrics.js');
  expect(result.current.recorderUrl).toBe('https://tracker.example/assets/recorder.js');
  expect(result.current.getShareUrl('report')).toBe(`${window.location.origin}/share/report`);
});

test('an optional hostUrl retains the standalone tracking-code host override', () => {
  vi.stubEnv('basePath', '/analytics');
  const { result } = renderHook(() => usePublicUrl(null, { hostUrl: 'https://legacy.example' }), {
    wrapper: Wrapper,
  });
  expect(result.current.trackerUrl).toBe('https://legacy.example/analytics/script.js');
});

test('Cloud share URLs include the application base path without changing hosted script URLs', () => {
  config.cloudMode = true;
  vi.stubEnv('basePath', '/analytics');
  vi.stubEnv('cloudUrl', 'https://cloud.example');
  const { result } = renderHook(() => usePublicUrl(), { wrapper: Wrapper });
  expect(result.current.getShareUrl('report')).toBe('https://cloud.example/analytics/share/report');
  expect(result.current.trackerUrl).toBe('https://cloud.example/script.js');
  expect(result.current.recorderUrl).toBe('https://cloud.example/recorder.js');
  expect(get).not.toHaveBeenCalled();
});

test('public shared views never request authenticated team settings', () => {
  share.value = { shareId: 'public-report' };
  const { result } = renderHook(() => usePublicUrl('private-team'), { wrapper: Wrapper });
  expect(get).not.toHaveBeenCalled();
  expect(result.current.isLoading).toBe(false);
  expect(result.current.error).toBeNull();
  expect(result.current.getShareUrl('public-report')).toBe(
    `${window.location.origin}/share/public-report`,
  );
});

test('feature overrides do not change the general script or share URLs', async () => {
  get.mockResolvedValue({
    id: 'team-a',
    publicUrl: 'https://analytics.example',
    linksUrl: 'https://example.com',
    pixelsUrl: 'https://pixel.example.com/p',
  });
  const { result } = renderHook(() => usePublicUrl('team-a'), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.linksUrl).toBe('https://example.com');
  expect(result.current.pixelsUrl).toBe('https://pixel.example.com/p');
  expect(result.current.trackerUrl).toBe('https://analytics.example/script.js');
  expect(result.current.recorderUrl).toBe('https://analytics.example/recorder.js');
  expect(result.current.getShareUrl('report')).toBe('https://analytics.example/share/report');
});
