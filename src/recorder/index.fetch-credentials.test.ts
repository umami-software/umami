import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';

let capturedEmit: ((event: unknown) => void) | null = null;

vi.mock('rrweb', () => ({
  addCustomEvent: vi.fn(),
  record: vi.fn((options?: { emit?: (event: unknown) => void }) => {
    capturedEmit = options?.emit ?? null;
    return vi.fn();
  }),
}));

const addedListeners: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
const originalAddEventListeners = new Map<EventTarget, EventTarget['addEventListener']>();

for (const target of [window, document] as EventTarget[]) {
  const addEventListener = target.addEventListener;
  originalAddEventListeners.set(target, addEventListener);

  target.addEventListener = ((type, listener, options) => {
    if (listener) addedListeners.push([target, type, listener, options]);
    addEventListener.call(target, type, listener, options);
  }) as EventTarget['addEventListener'];
}

afterAll(() => {
  for (const [target, addEventListener] of originalAddEventListeners) {
    target.addEventListener = addEventListener;
  }
});

afterEach(() => {
  for (const [target, type, listener, options] of addedListeners.splice(0)) {
    target.removeEventListener(type, listener, options as EventListenerOptions);
  }
  capturedEmit = null;
  delete (window as Window & { umami?: unknown }).umami;
  delete (window as Window & { umamiConfig?: unknown }).umamiConfig;
  delete (document as Document & { currentScript?: HTMLScriptElement | null }).currentScript;
  delete (document as Document & { readyState?: DocumentReadyState }).readyState;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const setupRecorder = async ({
  scriptAttr,
  globalConfig,
}: {
  scriptAttr?: string;
  globalConfig?: Record<string, unknown>;
} = {}) => {
  if (globalConfig) {
    (window as Window & { umamiConfig?: Record<string, unknown> }).umamiConfig = globalConfig;
    Object.defineProperties(document, {
      currentScript: { configurable: true, value: null },
      readyState: { configurable: true, value: 'complete' },
    });
  } else {
    const script = document.createElement('script');
    script.src = 'https://analytics.example.com/recorder.js';
    script.dataset.websiteId = 'website-id';
    if (scriptAttr) {
      script.dataset.fetchCredentials = scriptAttr;
    }
    Object.defineProperties(document, {
      currentScript: { configurable: true, value: script },
      readyState: { configurable: true, value: 'complete' },
    });
  }

  (window as Window & { umami?: { getSession: () => { cache: string } } }).umami = {
    getSession: () => ({ cache: 'session-cache-token' }),
  };

  const fetchMock = vi.fn().mockImplementation((url: string) => {
    if (url.endsWith('/recorder')) {
      return Promise.resolve({
        ok: true,
        json: vi.fn().mockResolvedValue({
          enabled: true,
          replayEnabled: true,
          heatmapEnabled: false,
          sampleRate: 1,
        }),
      });
    }
    return Promise.resolve({ ok: true });
  });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(capturedEmit).not.toBeNull());
  capturedEmit?.({ type: 2, timestamp: Date.now(), data: {} });
  window.dispatchEvent(new Event('pagehide'));

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

  return fetchMock;
};

describe('recorder fetch credentials', () => {
  test('defaults to omit when data-fetch-credentials is not set', async () => {
    const fetchMock = await setupRecorder();

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://analytics.example.com/api/websites/website-id/recorder',
    );
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'omit' });
    expect(fetchMock.mock.calls[1][0]).toBe('https://analytics.example.com/api/record');
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'omit' });
  });

  test('uses data-fetch-credentials attribute for config and record requests', async () => {
    const fetchMock = await setupRecorder({ scriptAttr: 'include' });

    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'include' });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'include' });
  });

  test('uses umamiConfig.fetchCredentials for config and record requests', async () => {
    const fetchMock = await setupRecorder({
      globalConfig: {
        websiteId: 'website-id',
        hostUrl: 'https://analytics.example.com',
        fetchCredentials: 'same-origin',
      },
    });

    expect(fetchMock.mock.calls[0][1]).toMatchObject({ credentials: 'same-origin' });
    expect(fetchMock.mock.calls[1][1]).toMatchObject({ credentials: 'same-origin' });
  });
});
