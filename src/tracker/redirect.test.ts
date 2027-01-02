import { expect, test, vi } from 'vitest';

// In its own file for the same reason as popstate.test.ts: history hooks outlive the test.
test('counts a client-side redirect once, under its final URL', async () => {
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

  const pageviews = () =>
    fetchMock.mock.calls
      .map(([, init]) => JSON.parse(init.body))
      .filter(request => request.type === 'event' && !request.payload.name)
      .map(({ payload }) => [new URL(payload.url).pathname, payload.referrer]);

  await vi.waitFor(() => expect(pageviews()).toEqual([['/', '']]));

  // A router opens /dashboard, whose index route redirects to /dashboard/overview.
  window.history.pushState({}, '', '/dashboard');
  window.history.replaceState({}, '', '/dashboard/overview');

  // Wait past the tracker's 300ms pageview delay so a duplicate view would show up.
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(pageviews()).toEqual([
    ['/', ''],
    ['/dashboard/overview', '/'],
  ]);

  // The next page is counted as usual.
  window.history.pushState({}, '', '/settings');
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(pageviews().slice(2)).toEqual([['/settings', '/dashboard/overview']]);

  // A page view sent by hand during the delay was counted, so it is the next referrer.
  window.history.pushState({}, '', '/page-a');
  await window.umami.track();
  window.history.pushState({}, '', '/page-b');
  await new Promise(resolve => setTimeout(resolve, 500));
  expect(pageviews().slice(3)).toEqual([
    ['/page-a', '/settings'],
    ['/page-b', '/page-a'],
  ]);
});
