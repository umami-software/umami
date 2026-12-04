import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, expect, test, vi } from 'vitest';
import { usePixelUrl } from './usePixelUrl';

const { get, config } = vi.hoisted(() => ({
  get: vi.fn(),
  config: { pixelsUrl: 'https://default.example/p', linksUrl: 'https://links.example/q' },
}));

vi.mock('./useApi', () => ({ useApi: () => ({ get, useQuery }) }));
vi.mock('./useConfig', () => ({ useConfig: () => config }));

let client: QueryClient;

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  get.mockReset();
  config.pixelsUrl = 'https://default.example/p';
});

function Wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

test('uses the instance URL for personal pixels without requesting a team', () => {
  const { result } = renderHook(() => usePixelUrl(), { wrapper: Wrapper });

  expect(result.current.getPixelUrl('example')).toBe('https://default.example/p/example');
  expect(result.current.isLoading).toBe(false);
  expect(get).not.toHaveBeenCalled();
});

test('falls back to the dashboard origin when the instance URL is not configured', () => {
  config.pixelsUrl = '';
  const { result } = renderHook(() => usePixelUrl(), { wrapper: Wrapper });

  expect(result.current.getPixelUrl('example')).toBe(`${window.location.origin}/p/example`);
});

test('waits for the team before exposing a URL and then uses its override', async () => {
  let resolve: (team: object) => void;
  get.mockReturnValue(
    new Promise(team => {
      resolve = team;
    }),
  );
  const { result } = renderHook(() => usePixelUrl('team-a'), { wrapper: Wrapper });

  expect(result.current.getPixelUrl('example')).toBeUndefined();
  expect(result.current.isLoading).toBe(true);

  await act(async () => resolve({ id: 'team-a', pixelsUrl: 'https://brand.example/analytics/p' }));

  await waitFor(() => {
    expect(result.current.getPixelUrl('example')).toBe('https://brand.example/analytics/p/example');
  });
});

test('uses the instance URL after a team with no override is loaded', async () => {
  get.mockResolvedValue({ id: 'team-a', pixelsUrl: null });
  const { result } = renderHook(() => usePixelUrl('team-a'), { wrapper: Wrapper });

  await waitFor(() => {
    expect(result.current.getPixelUrl('example')).toBe('https://default.example/p/example');
  });
});

test('does not carry a previous team URL into a newly selected team', async () => {
  get.mockResolvedValueOnce({ id: 'team-a', pixelsUrl: 'https://a.example/p' });
  let resolve: (team: object) => void;
  get.mockReturnValueOnce(
    new Promise(team => {
      resolve = team;
    }),
  );
  const { result, rerender } = renderHook(({ teamId }) => usePixelUrl(teamId), {
    initialProps: { teamId: 'team-a' },
    wrapper: Wrapper,
  });

  await waitFor(() =>
    expect(result.current.getPixelUrl('example')).toBe('https://a.example/p/example'),
  );
  rerender({ teamId: 'team-b' });

  expect(result.current.getPixelUrl('example')).toBeUndefined();
  expect(result.current.isLoading).toBe(true);

  await act(async () => resolve({ id: 'team-b', pixelsUrl: 'https://b.example/p' }));
  await waitFor(() =>
    expect(result.current.getPixelUrl('example')).toBe('https://b.example/p/example'),
  );
});

test('returns a load error instead of a potentially incorrect default URL', async () => {
  const error = new Error('Team could not be loaded.');
  get.mockRejectedValue(error);
  const { result } = renderHook(() => usePixelUrl('team-a'), { wrapper: Wrapper });

  await waitFor(() => expect(result.current.error).toBe(error));
  expect(result.current.isLoading).toBe(false);
  expect(result.current.getPixelUrl('example')).toBeUndefined();
});
