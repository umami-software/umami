import { beforeEach, describe, expect, test, vi } from 'vitest';

const { httpGet, httpPost } = vi.hoisted(() => ({
  httpGet: vi.fn(),
  httpPost: vi.fn(),
}));

vi.mock('@/lib/fetch', () => ({ httpGet, httpPost }));

vi.mock('@/lib/client', () => ({ getClientAuthToken: () => 'token' }));

// The store reads localStorage when it is created, so each test loads a fresh copy.
async function loadStore() {
  vi.resetModules();

  return import('./user-config');
}

function savedBodies() {
  return httpPost.mock.calls.map(([, body]) => body);
}

beforeEach(() => {
  localStorage.clear();
  httpGet.mockReset();
  httpPost.mockReset();
  httpPost.mockResolvedValue({ ok: true, data: {} });
});

describe('before the user settings load', () => {
  test('starts with the settings cached in localStorage', async () => {
    localStorage.setItem('umami.locale', JSON.stringify('fr-FR'));

    const { getUserConfig } = await loadStore();

    expect(getUserConfig('umami.locale')).toBe('fr-FR');
  });

  test('reads a theme saved before the user config existed', async () => {
    localStorage.setItem('theme', 'dark');

    const { getUserConfig } = await loadStore();

    expect(getUserConfig('umami.theme')).toBe('dark');
  });

  test('keeps changes in this browser only', async () => {
    const { getUserConfig, setUserConfig } = await loadStore();

    setUserConfig('umami.currency', 'EUR');

    expect(getUserConfig('umami.currency')).toBe('EUR');
    expect(JSON.parse(localStorage.getItem('umami.currency'))).toBe('EUR');
    expect(httpPost).not.toHaveBeenCalled();
  });
});

describe('loadUserConfig', () => {
  test('applies the saved settings and notifies listeners', async () => {
    httpGet.mockResolvedValue({ ok: true, data: { locale: 'de-DE' } });
    const { getUserConfig, loadUserConfig, onUserConfigChange } = await loadStore();
    const listener = vi.fn();
    onUserConfigChange('umami.locale', listener);

    await loadUserConfig('user-1');

    expect(getUserConfig('umami.locale')).toBe('de-DE');
    expect(JSON.parse(localStorage.getItem('umami.locale'))).toBe('de-DE');
    expect(listener).toHaveBeenCalledWith('de-DE');
  });

  test('uploads settings saved only in this browser the first time the user signs in here', async () => {
    localStorage.setItem('umami.locale', JSON.stringify('fr-FR'));
    localStorage.setItem('umami.currency', JSON.stringify('EUR'));
    httpGet.mockResolvedValue({ ok: true, data: { locale: 'de-DE' } });
    const { getUserConfig, loadUserConfig } = await loadStore();

    await loadUserConfig('user-1');

    // The server's value wins; the setting it lacks is uploaded.
    expect(getUserConfig('umami.locale')).toBe('de-DE');
    expect(getUserConfig('umami.currency')).toBe('EUR');
    expect(savedBodies()).toEqual([{ currency: 'EUR' }]);
  });

  test('does not move settings cached by another user of this browser into the new account', async () => {
    // user-1 used this browser before; the cache holds their settings.
    localStorage.setItem('umami.user-config.synced', JSON.stringify(['user-1']));
    localStorage.setItem('umami.timezone', JSON.stringify('Asia/Tokyo'));
    localStorage.setItem('umami.last-team', JSON.stringify('team-of-user-1'));
    httpGet.mockResolvedValue({ ok: true, data: { locale: 'de-DE' } });
    const { getUserConfig, loadUserConfig } = await loadStore();

    await loadUserConfig('user-2');

    expect(getUserConfig('umami.locale')).toBe('de-DE');
    expect(getUserConfig('umami.timezone')).toBeUndefined();
    expect(getUserConfig('umami.last-team')).toBeUndefined();
    expect(localStorage.getItem('umami.timezone')).toBeNull();
    expect(httpPost).not.toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem('umami.user-config.synced'))).toEqual([
      'user-1',
      'user-2',
    ]);
  });

  test('treats the server as the source of truth after the first sign-in', async () => {
    localStorage.setItem('umami.user-config.synced', JSON.stringify(['user-1']));
    localStorage.setItem('umami.currency', JSON.stringify('EUR'));
    httpGet.mockResolvedValue({ ok: true, data: {} });
    const { getUserConfig, loadUserConfig } = await loadStore();

    await loadUserConfig('user-1');

    expect(getUserConfig('umami.currency')).toBeUndefined();
    expect(localStorage.getItem('umami.currency')).toBeNull();
    expect(httpPost).not.toHaveBeenCalled();
  });

  test('retries the upload on the next load when it fails', async () => {
    localStorage.setItem('umami.currency', JSON.stringify('EUR'));
    httpGet.mockResolvedValue({ ok: true, data: {} });
    httpPost.mockResolvedValue({ ok: false, data: { error: { message: 'failed' } } });
    const { loadUserConfig } = await loadStore();

    await loadUserConfig('user-1');

    expect(localStorage.getItem('umami.user-config.synced')).toBeNull();
  });

  test('rejects when the settings cannot be loaded', async () => {
    httpGet.mockResolvedValue({ ok: false, data: { error: { message: 'Unauthorized' } } });
    const { loadUserConfig } = await loadStore();

    await expect(loadUserConfig('user-1')).rejects.toThrow('Unauthorized');
  });
});

describe('after the user settings load', () => {
  async function loadSynced() {
    localStorage.setItem('umami.user-config.synced', JSON.stringify(['user-1']));
    httpGet.mockResolvedValue({ ok: true, data: { currency: 'USD' } });
    const store = await loadStore();
    await store.loadUserConfig('user-1');

    return store;
  }

  test('saves changes to the server', async () => {
    const { setUserConfig } = await loadSynced();

    setUserConfig('umami.currency', 'EUR');
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalled());

    expect(savedBodies()).toEqual([{ currency: 'EUR' }]);
  });

  test('removes a setting on the server', async () => {
    const { getUserConfig, removeUserConfig } = await loadSynced();

    removeUserConfig('umami.currency');
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalled());

    expect(getUserConfig('umami.currency')).toBeUndefined();
    expect(savedBodies()).toEqual([{ currency: null }]);
  });

  test('does not save a setting that has not changed', async () => {
    const { setUserConfig } = await loadSynced();

    setUserConfig('umami.currency', 'USD');
    await Promise.resolve();

    expect(httpPost).not.toHaveBeenCalled();
  });

  test('saves changes one at a time, in order', async () => {
    const { setUserConfig } = await loadSynced();
    const { promise, resolve } = Promise.withResolvers<{ ok: boolean }>();
    httpPost.mockReturnValueOnce(promise);

    setUserConfig('umami.currency', 'EUR');
    setUserConfig('umami.currency', 'GBP');
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalledTimes(1));

    resolve({ ok: true });
    await vi.waitFor(() => expect(httpPost).toHaveBeenCalledTimes(2));

    expect(savedBodies()).toEqual([{ currency: 'EUR' }, { currency: 'GBP' }]);
  });
});
