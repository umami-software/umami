import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const rrwebMocks = vi.hoisted(() => ({
  record: vi.fn(() => vi.fn()),
  addCustomEvent: vi.fn(),
}));

vi.mock('rrweb', () => rrwebMocks);

const originalPushState = history.pushState.bind(history);
const originalReplaceState = history.replaceState.bind(history);

type RecorderConfigResponse = {
  enabled: boolean;
  replayEnabled?: boolean;
  heatmapEnabled?: boolean;
  sampleRate?: number;
  heatmapSampleRate?: number;
  maskLevel?: string;
  maxDuration?: number;
  blockSelector?: string;
};

type FetchCall = [string, RequestInit];

type TrackedListener = {
  target: EventTarget;
  type: string;
  listener: EventListenerOrEventListenerObject;
  options?: boolean | AddEventListenerOptions;
};

let trackedListeners: TrackedListener[] = [];

function trackEventListeners(target: EventTarget) {
  const originalAdd = target.addEventListener.bind(target);
  vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
    trackedListeners.push({ target, type, listener, options });
    originalAdd(type, listener, options);
  });
}

function getClickListeners() {
  return trackedListeners
    .filter(entry => entry.target === document && entry.type === 'click')
    .map(entry => entry.listener);
}

function invokeTrustedClick(
  target: EventTarget,
  coords: { x: number; y: number },
  composedPath?: EventTarget[],
) {
  const event = {
    isTrusted: true,
    button: 0,
    clientX: coords.x,
    clientY: coords.y,
    pageX: coords.x,
    pageY: coords.y,
    target,
    ...(composedPath ? { composedPath: () => composedPath } : {}),
  } as unknown as MouseEvent;

  for (const listener of getClickListeners()) {
    if (typeof listener === 'function') {
      listener(event);
    } else {
      listener.handleEvent(event);
    }
  }
}

async function bootRecorder(config: RecorderConfigResponse) {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/recorder.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.hostUrl = 'https://analytics.example.com';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
  });

  Reflect.set(window, 'umami', {
    getSession: () => ({ cache: 'session-token', website: 'website-id' }),
  });

  const fetchMock = vi.fn(async (url: string) => {
    if (url.endsWith('/recorder')) {
      return {
        ok: true,
        json: async () => config,
      };
    }

    return { ok: true, json: async () => ({}) };
  });

  vi.stubGlobal('fetch', fetchMock);

  await import('./index.js');

  await vi.waitFor(() => {
    expect(fetchMock).toHaveBeenCalledWith(
      'https://analytics.example.com/api/websites/website-id/recorder',
      { credentials: 'omit' },
    );
  });

  // Allow the async bootstrap promise chain to attach listeners.
  await Promise.resolve();
  await Promise.resolve();

  return fetchMock;
}

function getHeatmapEvents(fetchMock: ReturnType<typeof vi.fn>) {
  return (fetchMock.mock.calls as FetchCall[])
    .filter(([url]) => url.endsWith('/api/record'))
    .map(([, init]) => JSON.parse(String(init.body)))
    .filter(body => body.type === 'heatmap')
    .flatMap(body => body.payload.events);
}

function setDocumentMetrics({
  viewportW = 1280,
  viewportH = 800,
  pageW = 1280,
  pageH = 2000,
  scrollTop = 0,
  scrollLeft = 0,
}: {
  viewportW?: number;
  viewportH?: number;
  pageW?: number;
  pageH?: number;
  scrollTop?: number;
  scrollLeft?: number;
}) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: viewportW });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: viewportH });
  Object.defineProperty(window, 'scrollY', { configurable: true, value: scrollTop });
  Object.defineProperty(window, 'scrollX', { configurable: true, value: scrollLeft });

  for (const el of [document.documentElement, document.body]) {
    Object.defineProperty(el, 'scrollWidth', { configurable: true, value: pageW });
    Object.defineProperty(el, 'scrollHeight', { configurable: true, value: pageH });
    Object.defineProperty(el, 'clientWidth', { configurable: true, value: viewportW });
    Object.defineProperty(el, 'clientHeight', { configurable: true, value: viewportH });
    Object.defineProperty(el, 'offsetWidth', { configurable: true, value: viewportW });
    Object.defineProperty(el, 'offsetHeight', { configurable: true, value: pageH });
    Object.defineProperty(el, 'scrollTop', { configurable: true, value: scrollTop });
    Object.defineProperty(el, 'scrollLeft', { configurable: true, value: scrollLeft });
  }
}

beforeEach(() => {
  vi.useFakeTimers();
  trackedListeners = [];
  trackEventListeners(window);
  trackEventListeners(document);
  rrwebMocks.record.mockClear();
  rrwebMocks.addCustomEvent.mockClear();
  document.body.innerHTML = '';
  originalReplaceState({}, '', '/');
  setDocumentMetrics({});
});

afterEach(() => {
  for (const { target, type, listener, options } of trackedListeners) {
    target.removeEventListener(type, listener, options);
  }
  trackedListeners = [];
  vi.useRealTimers();
  history.pushState = originalPushState;
  history.replaceState = originalReplaceState;
  delete (window as Window & { umami?: unknown }).umami;
  delete (window as Window & { umamiConfig?: unknown }).umamiConfig;
  delete (document as Document & { currentScript?: HTMLScriptElement | null }).currentScript;
  delete (document as Document & { readyState?: DocumentReadyState }).readyState;
  delete (document as Document & { visibilityState?: DocumentVisibilityState }).visibilityState;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('recorder', () => {
  test('ignores heatmap clicks inside elements matching blockSelector', async () => {
    document.body.innerHTML = `
      <main data-umami-block="">
        <button id="private-btn"><span>Secret</span></button>
      </main>
      <button id="public-btn">Tickets</button>
    `;

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
      blockSelector: '[data-umami-block]',
    });

    const privateBtn = document.getElementById('private-btn');
    const privateText = privateBtn?.firstChild?.firstChild;
    const publicBtn = document.getElementById('public-btn');

    expect(privateBtn).not.toBeNull();
    expect(privateText).not.toBeNull();
    expect(publicBtn).not.toBeNull();

    if (privateBtn) invokeTrustedClick(privateBtn, { x: 100, y: 120 });
    if (privateText) invokeTrustedClick(privateText, { x: 105, y: 125 });
    if (publicBtn) invokeTrustedClick(publicBtn, { x: 300, y: 400 });

    vi.advanceTimersByTime(5000);

    const clicks = getHeatmapEvents(fetchMock).filter(event => event.type === 'click');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({ x: 300, y: 400, pageX: 300, pageY: 400 });
  });

  test('ignores heatmap clicks inside blocked elements within an open shadow root', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = `
      <div data-umami-block="">
        <button id="shadow-private">Secret</button>
      </div>
      <button id="shadow-public">Public</button>
    `;

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
      blockSelector: '[data-umami-block]',
    });

    const shadowPrivate = shadow.getElementById('shadow-private');
    const shadowBlockedWrapper = shadowPrivate?.parentElement;
    const shadowPublic = shadow.getElementById('shadow-public');

    expect(shadowPrivate).not.toBeNull();
    expect(shadowBlockedWrapper).not.toBeNull();
    expect(shadowPublic).not.toBeNull();

    // Document listeners see the shadow host as event.target, while composedPath() includes the shadow subtree.
    if (shadowPrivate && shadowBlockedWrapper) {
      invokeTrustedClick(host, { x: 110, y: 130 }, [
        shadowPrivate,
        shadowBlockedWrapper,
        shadow,
        host,
        document.body,
        document,
        window,
      ]);
    }
    if (shadowPublic) {
      invokeTrustedClick(host, { x: 240, y: 260 }, [
        shadowPublic,
        shadow,
        host,
        document.body,
        document,
        window,
      ]);
    }

    vi.advanceTimersByTime(5000);

    const clicks = getHeatmapEvents(fetchMock).filter(event => event.type === 'click');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({ x: 240, y: 260, pageX: 240, pageY: 260 });
  });

  test('does not break click recording when blockSelector is an invalid CSS selector', async () => {
    document.body.innerHTML = '<button id="public-btn">Tickets</button>';

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
      blockSelector: '[invalid-selector',
    });

    const publicBtn = document.getElementById('public-btn');
    expect(publicBtn).not.toBeNull();
    if (publicBtn) invokeTrustedClick(publicBtn, { x: 200, y: 250 });

    vi.advanceTimersByTime(5000);

    const clicks = getHeatmapEvents(fetchMock).filter(event => event.type === 'click');
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({ pageX: 200, pageY: 250 });
  });

  test('avoids full-DOM TreeWalker traversal on clicks and adds clamped scroll offset to top-level bounds', async () => {
    const appRoot = document.createElement('div');
    appRoot.id = 'app';
    const button = document.createElement('button');
    appRoot.appendChild(button);
    document.body.appendChild(appRoot);

    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 1200,
    });
    appRoot.getBoundingClientRect = () =>
      ({
        left: 0,
        top: -1200,
        right: 1280,
        bottom: 1300,
        width: 1280,
        height: 2500,
        x: 0,
        y: -1200,
        toJSON: () => ({}),
      }) as DOMRect;

    const treeWalkerSpy = vi.spyOn(document, 'createTreeWalker');

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
    });

    invokeTrustedClick(button, { x: 400, y: 300 });
    vi.advanceTimersByTime(5000);

    expect(treeWalkerSpy).not.toHaveBeenCalled();

    const clicks = getHeatmapEvents(fetchMock).filter(event => event.type === 'click');
    expect(clicks).toHaveLength(1);
    // Top-level child rect.bottom (1300) + clampedScrollTop (1200) = 2500.
    expect(clicks[0].pageH).toBe(2500);
  });

  test('records initial scroll depth after SPA navigation and flushes pending outgoing scroll', async () => {
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 0,
    });

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
    });

    // User scrolls down to 80% on "/" and navigates before the 400ms scroll debounce fires.
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 800,
    });
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(150);

    history.pushState({}, '', '/performances/123');
    // SPA resets scroll to top on the new route.
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 1600,
      scrollTop: 0,
    });

    // After 400ms, the new SPA route records its above-the-fold scroll depth (800 / 1600 = 50%).
    vi.advanceTimersByTime(400);
    vi.advanceTimersByTime(5000);

    const scrolls = getHeatmapEvents(fetchMock).filter(event => event.type === 'scroll');
    const byPath = scrolls.map(event => ({
      path: new URL(event.url).pathname,
      scrollPct: event.scrollPct,
    }));

    expect(byPath).toEqual([
      { path: '/', scrollPct: 40 },
      { path: '/', scrollPct: 80 },
      { path: '/performances/123', scrollPct: 50 },
    ]);
  });

  test('preserves initial scroll depth across two quick SPA navigations within 400ms without scrolling', async () => {
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 0,
    });

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
    });

    // Navigate to "/events" (pageH=1600 -> 50% above the fold), then quickly to "/performances/123" (pageH=1000 -> 80%).
    history.pushState({}, '', '/events');
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 1600,
      scrollTop: 0,
    });
    vi.advanceTimersByTime(150);

    history.pushState({}, '', '/performances/123');
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 1000,
      scrollTop: 0,
    });

    vi.advanceTimersByTime(400);
    vi.advanceTimersByTime(5000);

    const scrolls = getHeatmapEvents(fetchMock).filter(event => event.type === 'scroll');
    const byPath = scrolls.map(event => ({
      path: new URL(event.url).pathname,
      scrollPct: event.scrollPct,
    }));

    expect(byPath).toEqual([
      { path: '/', scrollPct: 40 },
      { path: '/events', scrollPct: 50 },
      { path: '/performances/123', scrollPct: 80 },
    ]);
  });

  test('does not attribute browser-restored popstate scroll position to the outgoing route', async () => {
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 0,
    });

    const fetchMock = await bootRecorder({
      enabled: true,
      replayEnabled: false,
      heatmapEnabled: true,
      heatmapSampleRate: 1,
    });

    // User starts scrolling on "/" (timer pending), then browser Back restores 90% scroll on "/prev".
    window.dispatchEvent(new Event('scroll'));
    vi.advanceTimersByTime(100);

    originalReplaceState({}, '', '/prev');
    setDocumentMetrics({
      viewportW: 1280,
      viewportH: 800,
      pageW: 1280,
      pageH: 2000,
      scrollTop: 1000,
    });
    window.dispatchEvent(new PopStateEvent('popstate'));

    vi.advanceTimersByTime(400);
    vi.advanceTimersByTime(5000);

    const scrolls = getHeatmapEvents(fetchMock).filter(event => event.type === 'scroll');
    const byPath = scrolls.map(event => ({
      path: new URL(event.url).pathname,
      scrollPct: event.scrollPct,
    }));

    expect(byPath).toEqual([
      { path: '/', scrollPct: 40 },
      { path: '/prev', scrollPct: 90 },
    ]);
  });

  test('emits rrweb url-change events on SPA navigation even when heatmaps are disabled', async () => {
    await bootRecorder({
      enabled: true,
      replayEnabled: true,
      heatmapEnabled: false,
      sampleRate: 1,
    });

    history.pushState({}, '', '/events');

    expect(rrwebMocks.addCustomEvent).toHaveBeenCalledWith('url-change', {
      url: 'http://localhost:3000/events',
    });
  });
});
