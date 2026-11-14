import { afterAll, afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BeforeSend } from './index';

// Each test loads a fresh tracker, but vi.resetModules() can't unload the earlier ones: their
// listeners, history hooks and timers stay live, and a later navigation (e.g. a hash change)
// makes them send page views through whichever fetch mock the current test installed. Record
// what each test sets up and remove it afterwards, so only the current test's tracker can send.
const originalPushState = history.pushState;
const originalReplaceState = history.replaceState;
const originalSetTimeout = globalThis.setTimeout;
const addedListeners: [EventTarget, string, EventListenerOrEventListenerObject, unknown][] = [];
const pendingTimers = new Set<ReturnType<typeof setTimeout>>();
const originalAddEventListeners = new Map<EventTarget, EventTarget['addEventListener']>();

for (const target of [window, document] as EventTarget[]) {
  const addEventListener = target.addEventListener;
  originalAddEventListeners.set(target, addEventListener);

  target.addEventListener = ((type, listener, options) => {
    if (listener) addedListeners.push([target, type, listener, options]);
    addEventListener.call(target, type, listener, options);
  }) as EventTarget['addEventListener'];
}

globalThis.setTimeout = ((
  handler: (...args: unknown[]) => void,
  delay?: number,
  ...args: unknown[]
) => {
  const id = originalSetTimeout(
    (...callbackArgs: unknown[]) => {
      pendingTimers.delete(id);
      handler(...callbackArgs);
    },
    delay,
    ...args,
  );
  pendingTimers.add(id);
  return id;
}) as typeof setTimeout;

afterAll(() => {
  globalThis.setTimeout = originalSetTimeout;
  for (const [target, addEventListener] of originalAddEventListeners) {
    target.addEventListener = addEventListener;
  }
});

afterEach(() => {
  for (const [target, type, listener, options] of addedListeners.splice(0)) {
    target.removeEventListener(type, listener, options as EventListenerOptions);
  }
  for (const id of pendingTimers) clearTimeout(id);
  pendingTimers.clear();
  history.pushState = originalPushState;
  history.replaceState = originalReplaceState;

  delete (window as Window & { umami?: unknown }).umami;
  delete (window as Window & { umamiConfig?: unknown }).umamiConfig;
  delete (document as Document & { currentScript?: HTMLScriptElement | null }).currentScript;
  delete (document as Document & { readyState?: DocumentReadyState }).readyState;
  delete (document as Document & { visibilityState?: DocumentVisibilityState }).visibilityState;
  delete (document as Document & { prerendering?: boolean }).prerendering;
  delete (navigator as Navigator & { globalPrivacyControl?: unknown }).globalPrivacyControl;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

test('identifies data-distinct-id before the initial page view', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.distinctId = 'visitor-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
  const requests = fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));

  expect(requests[0]).toMatchObject({
    type: 'identify',
    payload: { id: 'visitor-id', website: 'website-id' },
  });
  expect(requests[1]).toMatchObject({
    type: 'event',
    payload: { id: 'visitor-id', website: 'website-id' },
  });
});

const loadTracker = async (framed: boolean) => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);
  if (framed) vi.stubGlobal('top', {});
  window.name = 'umami.disabled';

  try {
    await import('./index');
    await window.umami.track('signup-button');
  } finally {
    window.name = '';
  }

  return fetchMock;
};

test('does not track when loaded in a frame named umami.disabled', async () => {
  expect(await loadTracker(true)).not.toHaveBeenCalled();
});

test('still tracks in a top-level window named umami.disabled', async () => {
  expect(await loadTracker(false)).toHaveBeenCalled();
});

test('ignores clicks dispatched on non-element targets', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  const errors: ErrorEvent[] = [];
  window.addEventListener('error', e => errors.push(e as ErrorEvent));

  document.dispatchEvent(new MouseEvent('click', { bubbles: true }));

  await new Promise(resolve => setTimeout(resolve, 0));

  expect(errors).toHaveLength(0);
});

// Clicks a same-tab tracked link against a collector that never responds.
const clickTrackedLink = async (beforeSend?: BeforeSend) => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });
  if (beforeSend) window.umamiConfig = { beforeSend };

  location.hash = '';
  const sent: { name?: string; keepalive: boolean; hashAtSend: string }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url, init) => {
      const { name } = JSON.parse(init.body).payload;
      sent.push({ name, keepalive: init.keepalive, hashAtSend: location.hash });
      return new Promise(() => {});
    }),
  );

  await import('./index');

  const link = document.createElement('a');
  link.href = '#buy';
  link.setAttribute('data-umami-event', 'buy-click');
  document.body.appendChild(link);

  // The tracker listens in the capture phase, so it has run by the time this fires.
  let held = false;
  link.addEventListener('click', e => (held = e.defaultPrevented), { once: true });
  link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  link.remove();

  await vi.waitFor(() => expect(sent.some(s => s.name === 'buy-click')).toBe(true));
  return { held, event: sent.find(s => s.name === 'buy-click') };
};

// A slow or stalled collector must never hold up the site's own navigation.
test('lets tracked link clicks navigate without waiting for the collector', async () => {
  const { held, event } = await clickTrackedLink();

  expect(held).toBe(false);
  // The event still goes out, as a keepalive request that can outlive the page.
  expect(event).toMatchObject({ keepalive: true });
});

test('does not hold tracked link clicks for a synchronous beforeSend', async () => {
  const { held, event } = await clickTrackedLink((_type, payload) => payload);

  expect(held).toBe(false);
  expect(event).toMatchObject({ keepalive: true });
});

// Navigating away would cancel an async beforeSend before its event is sent.
test('holds tracked link clicks until an async beforeSend settles, then navigates', async () => {
  const { held, event } = await clickTrackedLink(async (_type, payload) => {
    await new Promise(resolve => setTimeout(resolve, 20));
    return payload;
  });

  expect(held).toBe(true);
  // The event request starts before the page navigates.
  expect(event).toMatchObject({ keepalive: true, hashAtSend: '' });
  await vi.waitFor(() => expect(location.hash).toBe('#buy'));
});

// Hooks may return promise-likes that are not this window's Promise, e.g. a promise library,
// a polyfill that replaced window.Promise, or a promise from another frame.
test('holds tracked link clicks for a beforeSend that returns a non-native thenable', async () => {
  const { held, event } = await clickTrackedLink(
    (_type, payload) =>
      ({
        // biome-ignore lint/suspicious/noThenProperty: a non-native thenable is the case under test
        then: (resolve: (value: unknown) => void) => setTimeout(() => resolve(payload), 20),
      }) as unknown as Promise<Record<string, unknown>>,
  );

  expect(held).toBe(true);
  expect(event).toMatchObject({ keepalive: true, hashAtSend: '' });
  await vi.waitFor(() => expect(location.hash).toBe('#buy'));
});

test('configures tracker from umamiConfig only, with no data-* attributes', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    websiteId: 'global-website-id',
    tag: 'custom-tag',
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [url, init] = fetchMock.mock.calls[0];
  const request = JSON.parse(init.body);

  expect(url).toBe('https://analytics.example.com/api/send');
  expect(init.headers['x-umami-website-id']).toBe('global-website-id');
  expect(request.payload).toMatchObject({
    website: 'global-website-id',
    tag: 'custom-tag',
  });
});

test('data-* attribute takes precedence over umamiConfig', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'attr-website-id';
  script.dataset.tag = 'attr-tag';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    websiteId: 'global-website-id',
    tag: 'global-tag',
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [, init] = fetchMock.mock.calls[0];
  const request = JSON.parse(init.body);

  expect(init.headers['x-umami-website-id']).toBe('attr-website-id');
  expect(request.payload.website).toBe('attr-website-id');
  expect(request.payload.tag).toBe('attr-tag');
});

test('tracks when the hostname is in domains given as an array in umamiConfig', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    domains: ['other.com', location.hostname],
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
});

test('does not track when the hostname is not in domains given as an array in umamiConfig', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    domains: ['disallowed.com', 'other.com'],
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await new Promise(resolve => setTimeout(resolve, 50));
  expect(fetchMock).not.toHaveBeenCalled();
});

test('applies beforeSend given as a function in umamiConfig', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const beforeSendFn = vi.fn((_type, payload) => ({
    ...payload,
    customProp: 'modified',
  }));

  window.umamiConfig = {
    beforeSend: beforeSendFn,
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(beforeSendFn).toHaveBeenCalledWith('event', expect.any(Object));
  const [, init] = fetchMock.mock.calls[0];
  const request = JSON.parse(init.body);
  expect(request.payload.customProp).toBe('modified');
});

test('applies beforeSend given as a string name in umamiConfig', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const globalHook = vi.fn((_type, payload) => ({
    ...payload,
    fromWindowHook: true,
  }));
  (window as unknown as Record<string, unknown>).myBeforeSendHook = globalHook;

  window.umamiConfig = {
    beforeSend: 'myBeforeSendHook',
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  expect(globalHook).toHaveBeenCalled();
  const [, init] = fetchMock.mock.calls[0];
  const request = JSON.parse(init.body);
  expect(request.payload.fromWindowHook).toBe(true);

  delete (window as unknown as Record<string, unknown>).myBeforeSendHook;
});

test('does not initialize when there is no currentScript and no hostUrl', async () => {
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: null },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    websiteId: 'website-id',
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await new Promise(resolve => setTimeout(resolve, 50));
  expect(fetchMock).not.toHaveBeenCalled();
  expect(window.umami).toBeUndefined();
});

test('initializes without currentScript when websiteId and hostUrl are provided in umamiConfig', async () => {
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: null },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    websiteId: 'website-id',
    hostUrl: 'https://analytics.example.com',
  };

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toBe('https://analytics.example.com/api/send');
  expect(init.headers['x-umami-website-id']).toBe('website-id');
  expect(window.umami).toBeDefined();
});

const loadTrackerWithSalt = async (setup: (script: HTMLScriptElement) => void) => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  setup(script);

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  return JSON.parse(fetchMock.mock.calls[0][1].body).payload;
};

test('sends data-salt in the payload', async () => {
  const payload = await loadTrackerWithSalt(script => {
    script.dataset.salt = '2026-10-30';
  });

  expect(payload.salt).toBe('2026-10-30');
});

test('sends umamiConfig.salt in the payload', async () => {
  const payload = await loadTrackerWithSalt(() => {
    window.umamiConfig = { salt: '2026-10-30' };
  });

  expect(payload.salt).toBe('2026-10-30');
});

test('omits salt when it is not configured', async () => {
  const payload = await loadTrackerWithSalt(() => {});

  expect(payload).not.toHaveProperty('salt');
});

describe('data-salt-rotation', () => {
  // Wednesday
  const now = new Date('2026-11-04T15:30:00Z');

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'], now });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test.each([
    ['hourly', '2026-11-04T15'],
    ['daily', '2026-11-04'],
    ['weekly', '2026-11-01'],
    ['monthly', '2026-11'],
  ])('generates the salt for %s', async (rotation, expected) => {
    const payload = await loadTrackerWithSalt(script => {
      script.dataset.saltRotation = rotation;
    });

    expect(payload.salt).toBe(expected);
  });

  test('starts the week in the previous month when needed', async () => {
    vi.setSystemTime(new Date('2026-12-02T12:00:00Z'));

    const payload = await loadTrackerWithSalt(script => {
      script.dataset.saltRotation = 'weekly';
    });

    expect(payload.salt).toBe('2026-11-29');
  });

  test('reads umamiConfig.saltRotation', async () => {
    const payload = await loadTrackerWithSalt(() => {
      window.umamiConfig = { saltRotation: 'daily' };
    });

    expect(payload.salt).toBe('2026-11-04');
  });

  test('prefers an explicit salt', async () => {
    const payload = await loadTrackerWithSalt(script => {
      script.dataset.salt = 'explicit';
      script.dataset.saltRotation = 'daily';
    });

    expect(payload.salt).toBe('explicit');
  });

  test('omits salt for an unknown value', async () => {
    const payload = await loadTrackerWithSalt(script => {
      script.dataset.saltRotation = 'yearly';
    });

    expect(payload).not.toHaveProperty('salt');
  });

  test('rotates on a page that stays open', async () => {
    const payload = await loadTrackerWithSalt(script => {
      script.dataset.saltRotation = 'hourly';
    });
    expect(payload.salt).toBe('2026-11-04T15');

    vi.setSystemTime(new Date('2026-11-04T16:00:00Z'));
    const fetchMock = vi.mocked(fetch);
    await window.umami.track('later');

    const request = JSON.parse(fetchMock.mock.lastCall?.[1]?.body as string);
    expect(request.payload.salt).toBe('2026-11-04T16');
  });
});

test('records LCP and FCP when page is loaded in foreground and paint occurs before being hidden', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'visible' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  // Trigger paint and largest-contentful-paint observers while visible
  const paintObserver = observers.find(o => o.type === 'paint');
  paintObserver?.callback({
    getEntries: () => [{ name: 'first-contentful-paint', startTime: 600 }],
  });

  const lcpObserver = observers.find(o => o.type === 'largest-contentful-paint');
  lcpObserver?.callback({
    getEntries: () => [{ startTime: 900 }],
  });

  // Switch to hidden, triggering sendPerformance
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));

  await vi.waitFor(() => {
    const perfCall = fetchMock.mock.calls.find(([, init]) => {
      const parsed = JSON.parse(init.body);
      return parsed.type === 'performance';
    });
    expect(perfCall).toBeDefined();
  });

  // Trackers from earlier tests are still listening and send first, so read the last request
  const perfPayload = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;

  expect(perfPayload).toMatchObject({
    fcp: 600,
    lcp: 900,
  });
});

test('discards LCP and FCP when page is loaded in a background tab', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  // Initially loaded in background tab
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'hidden' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  // Paint deferred and fires after tab was already hidden from start
  const paintObserver = observers.find(o => o.type === 'paint');
  paintObserver?.callback({
    getEntries: () => [{ name: 'first-contentful-paint', startTime: 12000 }],
  });

  const lcpObserver = observers.find(o => o.type === 'largest-contentful-paint');
  lcpObserver?.callback({
    getEntries: () => [{ startTime: 15000 }],
  });

  // Trigger sendPerformance
  window.dispatchEvent(new Event('pagehide'));

  await vi.waitFor(() => {
    const perfCall = fetchMock.mock.calls.find(([, init]) => {
      const parsed = JSON.parse(init.body);
      return parsed.type === 'performance';
    });
    expect(perfCall).toBeDefined();
  });

  const perfPayload = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;

  expect(perfPayload.fcp).toBeUndefined();
  expect(perfPayload.lcp).toBeUndefined();
});

test('discards LCP and FCP when tab becomes hidden before paint fires', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  // Fallback paint entries recorded after tab was hidden
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(((type: string) => {
    if (type === 'paint') return [{ name: 'first-contentful-paint', startTime: 2500 }];
    if (type === 'largest-contentful-paint') return [{ startTime: 3000 }];
    return [];
  }) as unknown as typeof performance.getEntriesByType);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  // Initially visible
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'visible' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  // Tab becomes hidden at 300ms before paint
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  const event = new Event('visibilitychange');
  Object.defineProperty(event, 'timeStamp', { value: 300 });
  document.dispatchEvent(event);

  await vi.waitFor(() => {
    const perfCall = fetchMock.mock.calls.find(([, init]) => {
      const parsed = JSON.parse(init.body);
      return parsed.type === 'performance';
    });
    expect(perfCall).toBeDefined();
  });

  const perfPayload = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;

  expect(perfPayload.fcp).toBeUndefined();
  expect(perfPayload.lcp).toBeUndefined();
});

test('discards LCP and FCP when tab was loaded in background even if visible when tracker initializes', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  // Chromium visibility-state entry records page was hidden at start
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(((type: string) => {
    if (type === 'visibility-state') {
      return [{ name: 'hidden', startTime: 0 }];
    }
    return [];
  }) as unknown as typeof performance.getEntriesByType);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  // Visible at the moment tracker initializes (user switched to tab before tracker script ran)
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'visible' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  // Deferred paints fire after tab became visible
  const paintObserver = observers.find(o => o.type === 'paint');
  paintObserver?.callback({
    getEntries: () => [{ name: 'first-contentful-paint', startTime: 4100 }],
  });

  const lcpObserver = observers.find(o => o.type === 'largest-contentful-paint');
  lcpObserver?.callback({
    getEntries: () => [{ startTime: 4300 }],
  });

  window.dispatchEvent(new Event('pagehide'));

  await vi.waitFor(() => {
    const perfCall = fetchMock.mock.calls.find(([, init]) => {
      const parsed = JSON.parse(init.body);
      return parsed.type === 'performance';
    });
    expect(perfCall).toBeDefined();
  });

  const perfPayload = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;

  expect(perfPayload.fcp).toBeUndefined();
  expect(perfPayload.lcp).toBeUndefined();
});

test('does not accept deferred FCP/LCP after SPA history navigation on background-loaded page', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  // Loaded in background tab
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'hidden' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  // SPA navigation occurs after becoming visible
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
  window.history.pushState({}, '', '/new-page');

  // Deferred paints fire after navigation
  const paintObserver = observers.find(o => o.type === 'paint');
  paintObserver?.callback({
    getEntries: () => [{ name: 'first-contentful-paint', startTime: 3500 }],
  });

  const lcpObserver = observers.find(o => o.type === 'largest-contentful-paint');
  lcpObserver?.callback({
    getEntries: () => [{ startTime: 4000 }],
  });

  window.dispatchEvent(new Event('pagehide'));

  await vi.waitFor(() => {
    const perfCalls = fetchMock.mock.calls.filter(([, init]) => {
      const parsed = JSON.parse(init.body);
      return parsed.type === 'performance';
    });
    expect(perfCalls.length).toBeGreaterThan(0);
  });

  const perfPayloads = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .map(r => r.payload);

  for (const payload of perfPayloads) {
    expect(payload.fcp).toBeUndefined();
    expect(payload.lcp).toBeUndefined();
  }
});

test('records LCP and FCP relative to activation for a prerendered page', async () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    private callback: ObserverCallback;
    constructor(callback: ObserverCallback) {
      this.callback = callback;
    }
    observe({ type }: { type: string }) {
      observers.push({ type, callback: this.callback });
    }
    disconnect() {}
    takeRecords() {
      return [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  // Prerendering reports the document as hidden until it is activated
  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    prerendering: { configurable: true, value: true },
    visibilityState: { configurable: true, value: 'hidden' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  // The browser sets activationStart only once the page is activated
  const navigation = { responseStart: 50, activationStart: 0 };
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(((type: string) =>
    type === 'navigation' ? [navigation] : []) as unknown as typeof performance.getEntriesByType);

  await import('./index');

  // Entries recorded while prerendering arrive before activation
  observers.find(o => o.type === 'navigation')?.callback({ getEntries: () => [{ ...navigation }] });
  observers
    .find(o => o.type === 'paint')
    ?.callback({
      getEntries: () => [{ name: 'first-contentful-paint', startTime: 1500 }],
    });

  navigation.activationStart = 2000;
  Object.defineProperties(document, {
    prerendering: { configurable: true, value: false },
    visibilityState: { configurable: true, value: 'visible' },
  });
  document.dispatchEvent(new Event('prerenderingchange'));
  document.dispatchEvent(new Event('visibilitychange'));

  observers
    .find(o => o.type === 'largest-contentful-paint')
    ?.callback({ getEntries: () => [{ startTime: 2300 }] });

  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));

  await vi.waitFor(() => {
    expect(
      fetchMock.mock.calls.some(([, init]) => JSON.parse(init.body).type === 'performance'),
    ).toBe(true);
  });

  const perfPayload = fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;

  expect(perfPayload).toMatchObject({ ttfb: 0, fcp: 0, lcp: 300 });
});

test('sends errors with data-fetch-credentials', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.errors = 'true';
  script.dataset.fetchCredentials = 'include';
  script.dataset.autoPageview = 'false';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  await window.umami.captureException(new Error('umami test'));

  await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
  const [, init] = fetchMock.mock.calls[0];
  expect(JSON.parse(init.body)).toMatchObject({ type: 'error' });
  expect(init.credentials).toBe('include');
});

async function sendPerformanceWithObserver({
  supportedTypes = ['layout-shift'],
  pendingShifts = [],
}: {
  supportedTypes?: string[];
  pendingShifts?: object[];
} = {}) {
  class MockPerformanceObserver {
    static supportedEntryTypes = supportedTypes;
    type = '';
    observe({ type }: { type: string }) {
      // Like Safari, ignore an unsupported entry type without throwing
      this.type = type;
    }
    disconnect() {}
    takeRecords() {
      return this.type === 'layout-shift' ? pendingShifts.splice(0) : [];
    }
  }

  vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'visible' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
  document.dispatchEvent(new Event('visibilitychange'));

  await vi.waitFor(() => {
    expect(
      fetchMock.mock.calls.some(([, init]) => JSON.parse(init.body).type === 'performance'),
    ).toBe(true);
  });

  // Trackers from earlier tests are still listening and send first, so read the last request
  return fetchMock.mock.calls
    .map(([, init]) => JSON.parse(init.body))
    .filter(r => r.type === 'performance')
    .pop()?.payload;
}

test('reports a CLS of 0 when layout shifts are observed but none occur', async () => {
  vi.spyOn(performance, 'getEntriesByType').mockImplementation(((type: string) =>
    type === 'paint'
      ? [{ name: 'first-contentful-paint', startTime: 100 }]
      : []) as unknown as typeof performance.getEntriesByType);

  const payload = await sendPerformanceWithObserver();

  expect(payload.cls).toBe(0);
});

test('omits CLS when the browser cannot observe layout shifts', async () => {
  const payload = await sendPerformanceWithObserver({ supportedTypes: [] });

  expect(payload).not.toHaveProperty('cls');
});

test('counts layout shifts still pending when the report is sent', async () => {
  const payload = await sendPerformanceWithObserver({
    pendingShifts: [{ value: 0.25, startTime: 100, duration: 0, hadRecentInput: false }],
  });

  expect(payload.cls).toBe(0.25);
});

describe('start time with a defer script', () => {
  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;

  // Loads the tracker at `interactive`, where a `defer` script runs. `dclStarted` says whether
  // navigation timing shows DOMContentLoaded has already fired.
  const loadAtInteractive = async ({ performance: perf = false, dclStarted = false } = {}) => {
    const observers: { type: string; callback: ObserverCallback }[] = [];
    vi.stubGlobal(
      'PerformanceObserver',
      class {
        constructor(private callback: ObserverCallback) {}
        observe({ type }: { type: string }) {
          observers.push({ type, callback: this.callback });
        }
        disconnect() {}
        takeRecords() {
          return [];
        }
      },
    );
    vi.spyOn(performance, 'getEntriesByType').mockImplementation(((type: string) =>
      type === 'navigation'
        ? [{ domContentLoadedEventStart: dclStarted ? 120 : 0, responseStart: 50 }]
        : []) as unknown as typeof performance.getEntriesByType);

    const script = document.createElement('script');
    script.src = 'https://analytics.example.com/script.js';
    script.dataset.websiteId = 'website-id';
    script.dataset.beforeSend = 'laterDeferHook';
    if (perf) script.dataset.performance = 'true';

    Object.defineProperties(document, {
      currentScript: { configurable: true, value: script },
      readyState: { configurable: true, value: 'interactive' },
      visibilityState: { configurable: true, value: 'visible' },
    });

    const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
    vi.stubGlobal('fetch', fetchMock);

    await import('./index');

    const requests = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
    const deliver = (type: string, entries: unknown[]) =>
      observers.find(o => o.type === type)?.callback({ getEntries: () => entries });
    const lcp = (startTime: number) => deliver('largest-contentful-paint', [{ startTime }]);

    return { requests, lcp, deliver };
  };

  afterEach(() => {
    vi.useRealTimers();
    delete (window as unknown as Record<string, unknown>).laterDeferHook;
  });

  test('waits for DOMContentLoaded, so a beforeSend from a later defer script applies', async () => {
    const { requests } = await loadAtInteractive();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(requests()).toEqual([]);

    // A later `defer` script defines the hook before DOMContentLoaded
    (window as unknown as Record<string, unknown>).laterDeferHook = (
      _type: string,
      payload: object,
    ) => ({ ...payload, fromLaterScript: true });
    document.dispatchEvent(new Event('DOMContentLoaded'));

    await vi.waitFor(() => expect(requests()).toHaveLength(1));
    expect(requests()[0]).toMatchObject({ type: 'event', payload: { fromLaterScript: true } });
  });

  test('starts right away when DOMContentLoaded has already fired', async () => {
    const { requests } = await loadAtInteractive({ dclStarted: true });

    await vi.waitFor(() => expect(requests()).toHaveLength(1));
    expect(requests()[0]).toMatchObject({ type: 'event', payload: { website: 'website-id' } });
  });

  test('tracks a route change made before load', async () => {
    const { requests } = await loadAtInteractive();
    document.dispatchEvent(new Event('DOMContentLoaded'));

    window.history.pushState({}, '', '/before-load');
    const secondUrl = window.location.href;

    await vi.waitFor(() => expect(requests().map(r => r.payload.url)).toContain(secondUrl));
  });

  test('counts a replaceState to another path during load as a new page view', async () => {
    const { requests, lcp } = await loadAtInteractive({ performance: true });
    document.dispatchEvent(new Event('DOMContentLoaded'));
    const firstUrl = window.location.href;
    await vi.waitFor(() => expect(requests()).toHaveLength(1));
    lcp(900);

    // An SPA router can navigate with replaceState before `load`
    window.history.replaceState({}, '', '/replaced-before-load');
    const secondUrl = window.location.href;

    await vi.waitFor(() =>
      expect(
        requests()
          .filter(r => r.type === 'event')
          .map(r => r.payload.url),
      ).toEqual([firstUrl, secondUrl]),
    );
    expect(requests().find(r => r.type === 'performance').payload).toMatchObject({
      url: firstUrl,
      lcp: 900,
    });
  });

  test('keeps one page view when a script rewrites the URL before the tracker starts', async () => {
    window.history.replaceState({}, '', '/landing?utm_source=newsletter');
    const landingUrl = window.location.href;
    const { requests } = await loadAtInteractive();

    // A later defer script removes the tracking parameters, then hydration repeats the URL
    window.history.replaceState({}, '', '/landing');
    document.dispatchEvent(new Event('DOMContentLoaded'));
    window.history.replaceState({}, '', '/landing');

    // Wait past the tracker's 300ms page view delay so a second view would show up
    await new Promise(resolve => setTimeout(resolve, 500));
    expect(requests()).toHaveLength(1);
    expect(requests()[0].payload.url).toBe(landingUrl);
  });

  test('tracks back navigation when the router calls replaceState in its popstate handler', async () => {
    const { requests } = await loadAtInteractive();
    const firstUrl = window.location.href;
    // The router's listener runs before the tracker's, as it was added first
    window.addEventListener('popstate', () => window.history.replaceState({}, '', location.href));
    document.dispatchEvent(new Event('DOMContentLoaded'));

    window.history.pushState({}, '', '/page-b');
    await vi.waitFor(() => expect(requests()).toHaveLength(2));

    window.history.back();

    await vi.waitFor(() => expect(requests()).toHaveLength(3));
    expect(requests()[2].payload.url).toBe(firstUrl);
  });

  test('reports performance 10 seconds after load, not after DOMContentLoaded', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { requests } = await loadAtInteractive({ performance: true });
    document.dispatchEvent(new Event('DOMContentLoaded'));
    const performanceReports = () => requests().filter(r => r.type === 'performance');

    await vi.advanceTimersByTimeAsync(15000);
    expect(performanceReports()).toEqual([]);

    window.dispatchEvent(new Event('load'));
    await vi.advanceTimersByTimeAsync(9999);
    expect(performanceReports()).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(performanceReports()).toHaveLength(1);
  });

  test("reports the first page's performance under its own URL when the route changes before load", async () => {
    const { requests, lcp, deliver } = await loadAtInteractive({ performance: true });
    document.dispatchEvent(new Event('DOMContentLoaded'));
    const firstUrl = window.location.href;
    const performanceReports = () => requests().filter(r => r.type === 'performance');
    lcp(900);

    window.history.pushState({}, '', '/second-before-load');
    const secondUrl = window.location.href;
    await vi.waitFor(() => expect(performanceReports()).toHaveLength(1));
    expect(performanceReports()[0].payload).toMatchObject({ url: firstUrl, lcp: 900 });

    // The original document's navigation entry arrives once it finishes loading
    deliver('navigation', [{ responseStart: 250 }]);
    window.history.pushState({}, '', '/third');

    await vi.waitFor(() => expect(performanceReports()).toHaveLength(2));
    expect(performanceReports()[1].payload.url).toBe(secondUrl);
    expect(performanceReports()[1].payload).not.toHaveProperty('ttfb');
  });
});

test('disables tracking when data-global-privacy-control is true and navigator.globalPrivacyControl is true', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.globalPrivacyControl = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  Object.defineProperty(navigator, 'globalPrivacyControl', {
    configurable: true,
    value: true,
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  await window.umami.track('test-event');

  expect(fetchMock).not.toHaveBeenCalled();
});

test('disables tracking when data-do-not-track is true and navigator.globalPrivacyControl is true', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.doNotTrack = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  Object.defineProperty(navigator, 'globalPrivacyControl', {
    configurable: true,
    value: true,
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  await window.umami.track('test-event');

  expect(fetchMock).not.toHaveBeenCalled();
});

test('allows tracking when data-global-privacy-control is true but navigator.globalPrivacyControl is not true', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.globalPrivacyControl = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  Object.defineProperty(navigator, 'globalPrivacyControl', {
    configurable: true,
    value: false,
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  await window.umami.track('test-event');

  expect(fetchMock).toHaveBeenCalled();
});

test('disables tracking when umamiConfig.globalPrivacyControl is true and navigator.globalPrivacyControl is true', async () => {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  window.umamiConfig = {
    globalPrivacyControl: true,
  };

  Object.defineProperty(navigator, 'globalPrivacyControl', {
    configurable: true,
    value: true,
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  await window.umami.track('test-event');

  expect(fetchMock).not.toHaveBeenCalled();
});
