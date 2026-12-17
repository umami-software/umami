import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { getUserConfig } from '@/store/user-config';
import { checkVersion, useVersion } from './version';

vi.mock('@/store/user-config', () => ({
  getUserConfig: vi.fn(),
}));

const initialState = {
  current: '1.0.0',
  latest: null,
  hasUpdate: false,
  checked: false,
  releaseUrl: null,
};

function mockFetch(response: { ok: boolean; body?: any }) {
  return vi.fn().mockResolvedValue({
    ok: response.ok,
    json: async () => response.body,
  });
}

beforeEach(() => {
  useVersion.setState({ ...initialState }, true);
  vi.mocked(getUserConfig).mockReset();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('checkVersion', () => {
  test('does not update state when the request fails', async () => {
    vi.stubGlobal('fetch', mockFetch({ ok: false }));

    await checkVersion();

    const state = useVersion.getState();
    expect(state.checked).toBe(false);
    expect(state.latest).toBeNull();
  });

  test('marks an update available when latest is newer', async () => {
    vi.mocked(getUserConfig).mockReturnValue(null);
    vi.stubGlobal(
      'fetch',
      mockFetch({ ok: true, body: { latest: '2.0.0', url: 'https://release' } }),
    );

    await checkVersion();

    const state = useVersion.getState();
    expect(state.checked).toBe(true);
    expect(state.latest).toBe('2.0.0');
    expect(state.hasUpdate).toBe(true);
    expect(state.releaseUrl).toBe('https://release');
  });

  test('does not flag an update when latest is not newer', async () => {
    vi.mocked(getUserConfig).mockReturnValue(null);
    vi.stubGlobal('fetch', mockFetch({ ok: true, body: { latest: '0.9.0', url: 'x' } }));

    await checkVersion();

    const state = useVersion.getState();
    expect(state.checked).toBe(true);
    expect(state.hasUpdate).toBe(false);
  });

  test('does not flag an update when the latest version was already dismissed', async () => {
    vi.mocked(getUserConfig).mockReturnValue({ version: '2.0.0' });
    vi.stubGlobal('fetch', mockFetch({ ok: true, body: { latest: '2.0.0', url: 'x' } }));

    await checkVersion();

    const state = useVersion.getState();
    expect(state.checked).toBe(true);
    expect(state.hasUpdate).toBe(false);
  });
});
