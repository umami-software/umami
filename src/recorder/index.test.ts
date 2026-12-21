import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const rrweb = vi.hoisted(() => ({ record: vi.fn(), addCustomEvent: vi.fn() }));
vi.mock('rrweb', () => rrweb);

const originalPushState = history.pushState;
const originalReplaceState = history.replaceState;

beforeEach(() => {
  vi.resetModules();
  rrweb.record.mockReset().mockReturnValue(() => {});
  rrweb.addCustomEvent.mockReset();
});

afterEach(() => {
  history.pushState = originalPushState;
  history.replaceState = originalReplaceState;
  delete (window as any).umami;
  delete (window as any).umamiConfig;
  vi.unstubAllGlobals();
});

async function startRecorder(config: object = {}) {
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => ({
    ok: true,
    json: async () =>
      url.endsWith('/recorder')
        ? {
            enabled: true,
            replayEnabled: true,
            heatmapEnabled: true,
            sampleRate: 1,
            heatmapSampleRate: 1,
            ...config,
          }
        : {},
  }));
  vi.stubGlobal('fetch', fetchMock);

  (window as any).umami = { getSession: () => ({ cache: 'cache' }) };
  (window as any).umamiConfig = { websiteId: 'website-id', hostUrl: 'https://umami.example.com' };

  await import('./index');
  await vi.waitFor(() => expect(rrweb.record).toHaveBeenCalled());

  return { fetchMock, options: rrweb.record.mock.calls[0][0] };
}

test('never records hidden inputs, with or without a custom block selector', async () => {
  const { options } = await startRecorder();
  expect(options.blockSelector).toBe('input[type="hidden"]');

  vi.resetModules();
  rrweb.record.mockClear();

  const { options: custom } = await startRecorder({ blockSelector: '.private' });
  expect(custom.blockSelector).toBe('input[type="hidden"], .private');
});

test('leaves query strings and fragments out of recorded page URLs', async () => {
  const { fetchMock, options } = await startRecorder();

  options.emit({ type: 4, data: { href: 'https://example.com/reset?token=secret#secret' } });
  options.emit({ type: 2, data: {} });
  history.pushState(null, '', '/next?token=secret#secret');

  const replay = fetchMock.mock.calls
    .map(([, init]) => (init?.body ? JSON.parse(init.body as string) : null))
    .filter(body => body?.type === 'record')
    .flatMap(body => body.payload.events);

  expect(replay[0].data.href).toBe('https://example.com/reset');
  expect(rrweb.addCustomEvent).toHaveBeenCalledWith('url-change', {
    url: `${location.origin}/next`,
  });
});
