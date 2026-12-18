import { expect, test, vi } from 'vitest';

// Tracker instances keep their history hooks and timers for the life of the window, so this test
// lives in its own file (Vitest gives each file a fresh jsdom) and follows one tracker through a
// visit to a search page whose query string is excluded (#4897).
test('measures new states behind an excluded query string, one report at a time', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

  type ObserverCallback = (list: { getEntries: () => unknown[] }) => void;
  const observers: { type: string; callback: ObserverCallback }[] = [];

  class MockPerformanceObserver {
    static supportedEntryTypes = ['layout-shift'];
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

  window.history.replaceState({}, '', '/search');

  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-id';
  script.dataset.performance = 'true';
  script.dataset.excludeSearch = 'true';

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: 'complete' },
    visibilityState: { configurable: true, value: 'visible' },
  });

  const fetchMock = vi.fn().mockResolvedValue({ json: vi.fn().mockResolvedValue({}) });
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');

  const requests = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(init.body));
  const performanceReports = () =>
    requests()
      .filter(request => request.type === 'performance')
      .map(request => request.payload);

  const observe = (type: string, entry: object) =>
    observers
      .find(observer => observer.type === type)
      ?.callback({ getEntries: () => [{ startTime: performance.now(), ...entry }] });
  const layoutShift = (value: number) =>
    observe('layout-shift', { value, duration: 0, hadRecentInput: false });

  // 1. A query change before the first report has gone out keeps that report going, so the page
  //    load's metrics (here an LCP that lands after the change) stay in it.
  await vi.advanceTimersByTimeAsync(1_000);
  window.history.replaceState({}, '', '/search?tab=filters');
  await vi.advanceTimersByTimeAsync(560);
  observe('largest-contentful-paint', { startTime: 1_560 });

  await vi.advanceTimersByTimeAsync(8_440);
  expect(performanceReports()).toHaveLength(1);
  expect(performanceReports()[0]).toMatchObject({ lcp: 1_560 });

  // 2. Once it has gone out, a query change starts a new report: submitting the form, then the
  //    results shifting the layout.
  window.history.pushState({}, '', '/search?results=true');
  layoutShift(0.03647);

  await vi.advanceTimersByTimeAsync(10_000);
  expect(performanceReports()).toHaveLength(2);
  expect(performanceReports()[1]).toMatchObject({
    url: `${window.location.origin}/search`,
    cls: 0.03647,
  });

  //    A router repeating that URL (e.g. while restoring scroll) is not a new state.
  window.history.replaceState({}, '', '/search?results=true');
  await vi.advanceTimersByTimeAsync(10_000);
  expect(performanceReports()).toHaveLength(2);

  // 3. A search box updating the query on each keystroke starts one report, not one per key.
  for (const query of ['h', 'he', 'hel', 'hell', 'hello']) {
    window.history.replaceState({}, '', `/search?q=${query}`);
    await vi.advanceTimersByTimeAsync(200);
  }

  await vi.advanceTimersByTimeAsync(10_000);
  expect(performanceReports()).toHaveLength(3);

  // 4. Back and Forward across the excluded query string are new states too.
  window.history.back();
  await vi.waitFor(() => expect(window.location.search).toBe('?tab=filters'));
  layoutShift(0.125);

  await vi.advanceTimersByTimeAsync(10_000);
  expect(performanceReports()).toHaveLength(4);
  expect(performanceReports()[3]).toMatchObject({ cls: 0.125 });

  window.history.forward();
  await vi.waitFor(() => expect(window.location.search).toBe('?q=hello'));
  layoutShift(0.25);

  await vi.advanceTimersByTimeAsync(10_000);
  expect(performanceReports()).toHaveLength(5);
  expect(performanceReports()[4]).toMatchObject({ cls: 0.25 });

  // The stored URL never changed, so none of this added a page view.
  const pageviews = requests().filter(
    request => request.type === 'event' && !request.payload?.name,
  );
  expect(pageviews).toHaveLength(1);

  vi.useRealTimers();
});
