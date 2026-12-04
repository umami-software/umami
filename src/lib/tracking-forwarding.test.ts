import { describe, expect, test, vi } from 'vitest';
import { getTrackingForwardingGuide } from './public-forwarding';

type TrackingType = 'link' | 'pixel';

function getReadyGuide(
  type: TrackingType = 'link',
  publicEndpoint = 'https://brand.example/redirect',
  collectorBase = 'https://umami.example/analytics',
) {
  const guide = getTrackingForwardingGuide(type, publicEndpoint, collectorBase);
  if (guide.status !== 'ready') throw new Error(`Expected ready, got ${guide.status}`);
  return guide;
}

function createWorker(guide = getReadyGuide()) {
  const upstreamFetch = vi.fn().mockResolvedValue(
    new Response('upstream body', {
      headers: {
        'Content-Type': 'image/gif',
        'Cache-Control': 'public, max-age=3600',
        'Set-Cookie': 'session=private',
      },
    }),
  );
  // Execute the generated module with an isolated fetch, never the network.
  const worker = new Function(
    'fetch',
    guide.cloudflareWorker.replace('export default {', 'return {'),
  )(upstreamFetch) as { fetch(request: Request): Promise<Response> };
  return { worker, upstreamFetch };
}

describe.each([
  { type: 'link' as const, path: 'q' },
  { type: 'pixel' as const, path: 'p' },
])('$type forwarding', ({ type, path }) => {
  test('maps a complete endpoint to its native collector path', () => {
    const guide = getReadyGuide(type, ' HTTPS://BRAND.EXAMPLE/redirect/// ');
    expect(guide).toMatchObject({
      scope: type,
      sourcePattern: 'https://brand.example/redirect/{slug}',
      destinationPattern: `https://umami.example/analytics/${path}/{slug}`,
      cloudflareRoutes: ['https://brand.example/redirect/*'],
    });
  });

  test('permits a dedicated hostname with a root endpoint', async () => {
    const guide = getReadyGuide(type, 'https://brand.example');
    expect(guide.sourcePattern).toBe('https://brand.example/{slug}');
    expect(guide.cloudflareRoutes).toEqual(['https://brand.example/*']);
    const { worker, upstreamFetch } = createWorker(guide);
    await worker.fetch(new Request('https://brand.example/campaign'));
    expect(upstreamFetch.mock.calls[0][0].href).toBe(
      `https://umami.example/analytics/${path}/campaign`,
    );
  });

  test('allows disjoint paths on the same origin without intercepting its own upstream', async () => {
    const guide = getReadyGuide(type, 'https://umami.example/redirect');
    expect(guide.cloudflareRoutes).toEqual(['https://umami.example/redirect/*']);
    const { worker, upstreamFetch } = createWorker(guide);
    await worker.fetch(new Request('https://umami.example/redirect/campaign'));
    expect(upstreamFetch.mock.calls[0][0].href).toBe(
      `https://umami.example/analytics/${path}/campaign`,
    );
  });

  test.each(['', '/analytics', `/analytics/${path}/campaign`])(
    'withholds a same-origin prefix that would intercept the upstream: %s',
    prefix => {
      expect(
        getTrackingForwardingGuide(
          type,
          `https://umami.example${prefix}`,
          'https://umami.example/analytics',
        ),
      ).toEqual({ status: 'overlapping-paths' });
    },
  );

  test('recognizes the exact collector endpoint as already configured', () => {
    expect(
      getTrackingForwardingGuide(
        type,
        `https://umami.example/analytics/${path}`,
        'https://umami.example/analytics',
      ),
    ).toEqual({ status: 'same-url' });
  });

  test('generates a narrow Nginx prefix and a literal upstream URI', () => {
    const guide = getReadyGuide(type, 'https://brand.example/out');
    expect(guide.nginxConfig).toMatch(/location \^~ "?\/out\/"? \{/);
    expect(guide.nginxConfig).toContain(`proxy_pass https://umami.example/analytics/${path}/;`);
    expect(guide.nginxConfig).not.toMatch(/location\s+(?:\^~\s+)?"?\/"?\s*\{/);
    expect(guide.nginxConfig).not.toContain('proxy_pass $');
    expect(guide.nginxConfig).toContain('proxy_set_header Cookie "";');
    expect(guide.nginxConfig).toContain('proxy_set_header Authorization "";');
    expect(guide.nginxConfig).toContain('proxy_cache off;');
    expect(guide.nginxConfig).toContain('proxy_redirect off;');
  });

  test.each(['campaign-name', 'campaign%20launch', 'caf%C3%A9', 'a%2Fb', 'a%25b', 'email+id'])(
    'preserves a single raw slug segment, optional trailing slash, and query: %s',
    async slug => {
      const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
      const response = await worker.fetch(
        new Request(`https://brand.example/redirect/${slug}/?source=mail&value=a%2Bb`),
      );
      const [url, options] = upstreamFetch.mock.calls[0];
      expect(url.href).toBe(
        `https://umami.example/analytics/${path}/${slug}/?source=mail&value=a%2Bb`,
      );
      expect(options).toMatchObject({ method: 'GET', redirect: 'manual', cache: 'no-store' });
      expect(response.status).toBe(200);
      expect(await response.text()).toBe('upstream body');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('Set-Cookie')).toBeNull();
    },
  );

  test.each([
    'https://other.example/redirect/slug',
    'http://brand.example/redirect/slug',
    'https://brand.example/redirected/slug',
    'https://brand.example/other/slug',
    'https://brand.example/redirect',
    'https://brand.example/redirect/',
    'https://brand.example/redirect/one/two',
    'https://brand.example/redirect/one//',
    'https://brand.example/redirect/../outside',
  ])('rejects an unrelated request before any upstream fetch: %s', async url => {
    const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
    const response = await worker.fetch(new Request(url));
    expect(response.status).toBe(404);
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  test('preserves method, body and attribution while removing credentials and spoofed IPs', async () => {
    const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
    const response = await worker.fetch(
      new Request('https://brand.example/redirect/slug?target=https://evil.example', {
        method: 'POST',
        body: 'payload=example',
        headers: {
          Host: 'evil.example',
          Cookie: 'private=cookie',
          Authorization: 'Bearer private',
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'test-browser',
          Referer: 'https://website.example/article',
          'CF-Connecting-IP': '203.0.113.10',
          'X-Umami-Client-IP': 'spoofed',
          'True-Client-IP': 'spoofed',
          'X-Real-IP': 'spoofed',
          'X-Forwarded-For': 'spoofed',
          Forwarded: 'for=spoofed',
          'Fastly-Client-IP': 'spoofed',
        },
      }),
    );
    const [url, options] = upstreamFetch.mock.calls[0];
    expect(url.origin).toBe('https://umami.example');
    expect(url.pathname).toBe(`/analytics/${path}/slug`);
    expect(url.search).toBe('?target=https://evil.example');
    expect(options).toMatchObject({ method: 'POST', redirect: 'manual', cache: 'no-store' });
    expect(await new Response(options.body).text()).toBe('payload=example');
    for (const name of [
      'Host',
      'Cookie',
      'Authorization',
      'CF-Connecting-IP',
      'X-Umami-Client-IP',
      'Forwarded',
      'Fastly-Client-IP',
    ]) {
      expect(options.headers.get(name)).toBeNull();
    }
    for (const name of ['True-Client-IP', 'X-Real-IP', 'X-Forwarded-For']) {
      expect(options.headers.get(name)).toBe('203.0.113.10');
    }
    expect(options.headers.get('User-Agent')).toBe('test-browser');
    expect(options.headers.get('Referer')).toBe('https://website.example/article');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });

  test.each(['HEAD', 'OPTIONS'])(
    'preserves %s without adding a body or losing upstream CORS headers',
    async method => {
      const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
      const status = method === 'OPTIONS' ? 204 : 200;
      upstreamFetch.mockResolvedValueOnce(
        new Response(null, {
          status,
          headers: {
            'Access-Control-Allow-Origin': 'https://website.example',
            'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
          },
        }),
      );
      const response = await worker.fetch(
        new Request('https://brand.example/redirect/slug', {
          method,
          headers: { Origin: 'https://website.example' },
        }),
      );
      const options = upstreamFetch.mock.calls[0][1];
      expect(options).toMatchObject({ method, redirect: 'manual', cache: 'no-store' });
      expect(options.body ?? null).toBeNull();
      expect(options.headers.get('Origin')).toBe('https://website.example');
      expect(response.status).toBe(status);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://website.example');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    },
  );

  test.each([
    'https://umami.example/analytics/share/example?kept=yes#section',
    'https://external.example/landing?kept=yes#section',
    'myapp://open/item?kept=yes',
    'mailto:hello@example.com?subject=Hello',
    '/relative/destination',
  ])('preserves an upstream redirect destination exactly: %s', async location => {
    const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
    upstreamFetch.mockResolvedValueOnce(
      new Response(null, { status: 307, headers: { Location: location } }),
    );
    const response = await worker.fetch(new Request('https://brand.example/redirect/slug'));
    expect(response.status).toBe(307);
    expect(response.headers.get('Location')).toBe(location);
    expect(upstreamFetch.mock.calls[0][1].redirect).toBe('manual');
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });

  test('returns an upstream failure without caching or retrying', async () => {
    const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
    upstreamFetch.mockResolvedValueOnce(new Response('unavailable', { status: 503 }));
    const response = await worker.fetch(new Request('https://brand.example/redirect/slug'));
    expect(response.status).toBe(503);
    expect(await response.text()).toBe('unavailable');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });

  test('returns a non-cacheable 502 after a network failure', async () => {
    const { worker, upstreamFetch } = createWorker(getReadyGuide(type));
    upstreamFetch.mockRejectedValueOnce(new Error('network failure'));
    const response = await worker.fetch(new Request('https://brand.example/redirect/slug'));
    expect(response.status).toBe(502);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });
});

describe('tracking guide configuration', () => {
  test('does not make a network request when generating the guide', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      getReadyGuide();
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  test.each(['', '   '])('explains an empty endpoint: %s', value => {
    expect(getTrackingForwardingGuide('link', value, 'https://umami.example')).toEqual({
      status: 'empty',
    });
  });

  test.each([
    'brand.example/q',
    'https://user:secret@brand.example/q',
    'https://brand.example/q?campaign=test',
    'https://brand.example/q#fragment',
    'javascript:alert(1)',
  ])('rejects invalid endpoint configuration: %s', value => {
    expect(getTrackingForwardingGuide('link', value, 'https://umami.example')).toEqual({
      status: 'invalid-public-url',
    });
  });

  test.each([
    '',
    'file:///analytics',
    'https://user@umami.example',
    'https://umami.example/?query=1',
  ])('requires a valid collector base: %s', value => {
    expect(getTrackingForwardingGuide('pixel', 'https://pixel.example/p', value)).toEqual({
      status: 'invalid-collector-url',
    });
  });

  test.each(['/encoded%2Fpath', '/encoded%20path', '/a//b', '/$variable'])(
    'withholds provider examples for ambiguous or special path syntax: %s',
    path => {
      expect(
        getTrackingForwardingGuide('link', `https://brand.example${path}`, 'https://umami.example'),
      ).toEqual({ status: 'unsupported-path' });
    },
  );

  test.each([
    'http://localhost:3000/q',
    'https://127.0.0.1/q',
    'http://[::1]:3000/q',
    'https://brand.example:8443/q',
  ])('does not generate an unsupported Cloudflare hostname route: %s', value => {
    expect(getReadyGuide('link', value).cloudflareRoutes).toBeNull();
  });

  test('keeps an HTTP route limited to the configured scheme and endpoint', () => {
    expect(getReadyGuide('link', 'http://brand.example/q').cloudflareRoutes).toEqual([
      'http://brand.example/q/*',
    ]);
  });
});
