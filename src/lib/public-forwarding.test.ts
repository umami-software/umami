import { describe, expect, test, vi } from 'vitest';
import { getPublicForwardingGuide } from './public-forwarding';

function getReadyGuide(
  publicUrl = 'https://public.example.com/analytics',
  umamiUrl = 'https://umami.example.com/analytics',
  options = {},
) {
  const guide = getPublicForwardingGuide(publicUrl, umamiUrl, options);
  if (guide.status !== 'ready') throw new Error(`Expected ready, got ${guide.status}`);
  return guide;
}

function createWorker(guide = getReadyGuide()) {
  const upstreamFetch = vi.fn().mockResolvedValue(
    new Response('<html>Umami</html>', {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
        'Set-Cookie': 'session=upstream',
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

describe('public forwarding guide', () => {
  test.each(['', '   '])('explains an empty draft: %s', value => {
    expect(getPublicForwardingGuide(value, 'https://umami.example.com')).toEqual({
      status: 'empty',
    });
  });

  test.each([
    'public.example.com',
    'javascript:alert(1)',
    'https://user:password@public.example.com',
    'https://public.example.com/?secret=value',
    'https://public.example.com/#hash',
    'https://public.example.com/p\nadd_header',
    'https://public.example.com;bad',
  ])('does not generate configuration for an invalid public URL: %s', value => {
    expect(getPublicForwardingGuide(value, 'https://umami.example.com')).toEqual({
      status: 'invalid-public-url',
    });
  });

  test.each(['', 'undefined', 'file:///analytics', 'https://user@umami.example.com'])(
    'requires a valid actual Umami URL: %s',
    value => {
      expect(getPublicForwardingGuide('https://public.example.com', value)).toEqual({
        status: 'invalid-collector-url',
      });
    },
  );

  test.each(['/a%2fb', '/a%20b', '/a%0ab', '/a/%ZZ', '/a//b', '/a/$host', '/caf\u00e9'])(
    'withholds unsafe or ambiguous provider path examples: %s',
    path => {
      expect(
        getPublicForwardingGuide(
          `https://public.example.com${path}`,
          `https://umami.example.com${path}`,
        ),
      ).toEqual({ status: 'unsupported-path' });
    },
  );

  test.each([
    ['https://public.example.com/prefix', 'https://umami.example.com'],
    ['https://public.example.com', 'https://umami.example.com/analytics'],
    ['https://public.example.com/other', 'https://umami.example.com/analytics'],
  ])('requires the same BASE_PATH for app assets and navigation: %s -> %s', (source, target) => {
    expect(getPublicForwardingGuide(source, target)).toEqual({ status: 'path-mismatch' });
  });

  test.each(['https://umami.example.com/analytics', ' HTTPS://UMAMI.EXAMPLE.COM/analytics/// '])(
    'does not generate a proxy back to the same Umami address: %s',
    value => {
      expect(getPublicForwardingGuide(value, 'https://umami.example.com/analytics')).toEqual({
        status: 'same-url',
      });
    },
  );

  test('describes one complete app alias using the matching instance subpath', () => {
    const guide = getReadyGuide(
      ' HTTPS://PUBLIC.EXAMPLE.COM/analytics/// ',
      'https://umami.example.com/analytics/',
    );
    expect(guide).toMatchObject({
      publicBaseUrl: 'https://public.example.com/analytics',
      collectorBaseUrl: 'https://umami.example.com/analytics',
      sourcePattern: 'https://public.example.com/analytics/{path}',
      destinationPattern: 'https://umami.example.com/analytics/{path}',
      cloudflareRoutes: ['https://public.example.com/*'],
    });
    expect(guide.nginxConfig).toContain('location ~ "^/analytics(?:/|$)" {');
    expect(guide.nginxConfig).toContain('proxy_pass https://umami.example.com;');
  });

  test('supports a root-mounted instance', () => {
    const guide = getReadyGuide('https://public.example.com', 'https://umami.example.com');
    expect(guide.sourcePattern).toBe('https://public.example.com/{path}');
    expect(guide.nginxConfig).toContain('location / {');
  });

  test.each([
    'http://localhost:3000/analytics',
    'https://127.0.0.1/analytics',
    'http://[::1]:3000/analytics',
    'https://public.example.com:8443/analytics',
    'http://umami.example.com/analytics',
  ])('does not offer an invalid Cloudflare custom hostname: %s', value => {
    expect(getReadyGuide(value).cloudflareRoutes).toBeNull();
  });

  test('does not fetch either URL while generating examples', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    getReadyGuide();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('Nginx preserves request bodies, API headers, redirects and fixed upstream routing', () => {
    const { nginxConfig } = getReadyGuide();
    expect(nginxConfig).not.toContain('proxy_pass_request_headers off');
    expect(nginxConfig).not.toContain('proxy_pass_request_body off');
    expect(nginxConfig).toContain('proxy_set_header Host $proxy_host;');
    expect(nginxConfig).toContain('proxy_set_header Authorization $umami_authorization;');
    expect(nginxConfig).toContain('proxy_set_header Cookie "";');
    expect(nginxConfig).toContain('proxy_hide_header Set-Cookie;');
    expect(nginxConfig).toContain('proxy_next_upstream off;');
    expect(nginxConfig).toContain('proxy_intercept_errors off;');
    expect(nginxConfig).toContain('proxy_cache off;');
    expect(nginxConfig).toContain('proxy_redirect off;');
    expect(nginxConfig).not.toContain('proxy_hide_header Location');
    expect(nginxConfig).toContain('proxy_ssl_verify on;');
    expect(nginxConfig).toContain('proxy_ssl_verify_depth 3;');
    expect(nginxConfig).not.toContain('$proxy_add_x_forwarded_for');
    expect(nginxConfig).not.toContain('proxy_pass $');
  });

  test('ignores unsafe optional path hints instead of interpolating configuration', () => {
    const unsafe = 'evil";return200;';
    const guide = getReadyGuide(undefined, undefined, { scriptPath: unsafe, collectPath: unsafe });
    expect(guide.nginxConfig).not.toContain(unsafe);
    expect(guide.cloudflareWorker).not.toContain(unsafe);
    expect(() => createWorker(guide)).not.toThrow();
  });

  test('supports an HTTP origin without generating TLS configuration', () => {
    const guide = getReadyGuide(
      'https://public.example.com/analytics',
      'http://127.0.0.1:3000/analytics',
    );
    expect(guide.nginxConfig).toContain('proxy_pass http://127.0.0.1:3000;');
    expect(guide.nginxConfig).not.toContain('proxy_ssl_');
  });

  test.each([
    ['https://public.example.com:8443/analytics', 'public.example.com:8443'],
    ['http://[::1]:3000/analytics', '[::1]:3000'],
  ])('preserves the public hostname and port in Nginx: %s', (url, host) => {
    expect(getReadyGuide(url).nginxConfig).toContain(
      `proxy_set_header X-Forwarded-Host "${host}";`,
    );
  });
});

describe('generated public Cloudflare proxy', () => {
  test('forwards share HTML and query parameters to the fixed origin without caching', async () => {
    const { worker, upstreamFetch } = createWorker();
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/share/abcdefgh?theme=dark&value=a%2Bb'),
    );
    const [url, options] = upstreamFetch.mock.calls[0];
    expect(url.href).toBe(
      'https://umami.example.com/analytics/share/abcdefgh?theme=dark&value=a%2Bb',
    );
    expect(options).toMatchObject({ method: 'GET', redirect: 'manual', cache: 'no-store' });
    expect(await response.text()).toBe('<html>Umami</html>');
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Set-Cookie')).toBeNull();
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });

  test.each([
    '/api/send',
    '/api/batch',
    '/api/record',
    '/p/abcdefgh',
    '/q/abcdefgh',
    '/api/websites/id/recorder',
  ])(
    'strips collector credentials by path while preserving its body and attribution: %s',
    async path => {
      const { worker, upstreamFetch } = createWorker();
      const event = { type: 'event', payload: { website: 'id', url: '/article' } };
      const body = JSON.stringify(path === '/api/batch' ? [event] : event);
      const method = ['/api/send', '/api/batch', '/api/record'].includes(path) ? 'POST' : 'GET';
      await worker.fetch(
        new Request(`https://public.example.com/analytics${path}`, {
          method,
          body: method === 'POST' ? body : undefined,
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.10',
            'True-Client-IP': 'spoofed',
            'X-Forwarded-For': 'spoofed',
            'User-Agent': 'test-browser',
            Referer: 'https://website.example.com/article',
            Cookie: 'visitor=private',
            Authorization: 'Bearer private',
          },
        }),
      );
      const [url, options] = upstreamFetch.mock.calls[0];
      expect(url.href).toBe(`https://umami.example.com/analytics${path}`);
      expect(options.method).toBe(method);
      if (method === 'POST') expect(await new Response(options.body).text()).toBe(body);
      else expect(options.body).toBeUndefined();
      expect(options.headers.get('Authorization')).toBeNull();
      expect(options.headers.get('Cookie')).toBeNull();
      expect(options.headers.get('True-Client-IP')).toBe('203.0.113.10');
      expect(options.headers.get('X-Forwarded-For')).toBe('203.0.113.10');
      expect(options.headers.get('User-Agent')).toBe('test-browser');
      expect(options.headers.get('Referer')).toBe('https://website.example.com/article');
      expect(options.headers.get('Host')).toBeNull();
    },
  );

  test('preserves tracker metadata and strips credentials on a configured collection alias', async () => {
    const { worker, upstreamFetch } = createWorker();
    await worker.fetch(
      new Request('https://public.example.com/analytics/events', {
        method: 'POST',
        body: '{}',
        headers: {
          Authorization: 'Bearer private',
          'X-Umami-Cache': 'cache-token',
          'X-Umami-Website-Id': 'website-id',
          'X-Umami-Hostname': 'website.example.com',
        },
      }),
    );
    const { headers, cache } = upstreamFetch.mock.calls[0][1];
    expect(headers.get('Authorization')).toBeNull();
    expect(headers.get('X-Umami-Cache')).toBe('cache-token');
    expect(headers.get('X-Umami-Website-Id')).toBe('website-id');
    expect(headers.get('X-Umami-Hostname')).toBe('website.example.com');
    expect(cache).toBe('no-store');
  });

  test('does not forward spoofed client-IP headers when the trusted edge address is absent', async () => {
    const { worker, upstreamFetch } = createWorker();
    await worker.fetch(
      new Request('https://public.example.com/analytics/api/send', {
        method: 'POST',
        body: '{}',
        headers: {
          'True-Client-IP': 'spoofed',
          'Fastly-Client-IP': 'spoofed',
          'X-Umami-Client-IP': 'spoofed',
          'X-Forwarded-For': 'spoofed',
        },
      }),
    );
    const { headers } = upstreamFetch.mock.calls[0][1];
    for (const name of [
      'True-Client-IP',
      'Fastly-Client-IP',
      'X-Umami-Client-IP',
      'X-Forwarded-For',
    ]) {
      expect(headers.get(name)).toBeNull();
    }
  });

  test('preserves authenticated API requests and share authorization headers', async () => {
    const { worker, upstreamFetch } = createWorker();
    const body = '{"name":"Shared report"}';
    await worker.fetch(
      new Request('https://public.example.com/analytics/api/share/id/abcdefgh', {
        method: 'PATCH',
        body,
        headers: {
          Authorization: 'Bearer app-token',
          'X-Umami-Share-Token': 'share-token',
          'X-Umami-Share-Context': '1',
          Cookie: 'unrelated=private',
        },
      }),
    );
    const options = upstreamFetch.mock.calls[0][1];
    expect(options.method).toBe('PATCH');
    expect(await new Response(options.body).text()).toBe(body);
    expect(options.headers.get('Authorization')).toBe('Bearer app-token');
    expect(options.headers.get('X-Umami-Share-Token')).toBe('share-token');
    expect(options.headers.get('X-Umami-Share-Context')).toBe('1');
    expect(options.headers.get('Cookie')).toBeNull();
  });

  test('forwards OPTIONS and returns CORS headers without inventing a preflight response', async () => {
    const { worker, upstreamFetch } = createWorker();
    upstreamFetch.mockResolvedValueOnce(
      new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, x-umami-cache',
        },
      }),
    );
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/api/send', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://website.example.com',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'Content-Type, x-umami-cache',
        },
      }),
    );
    const options = upstreamFetch.mock.calls[0][1];
    expect(options.method).toBe('OPTIONS');
    expect(options.headers.get('Origin')).toBe('https://website.example.com');
    expect(options.headers.get('Access-Control-Request-Method')).toBe('POST');
    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
    expect(response.headers.get('Access-Control-Allow-Headers')).toBe(
      'Content-Type, x-umami-cache',
    );
  });

  test.each([
    ['/script.js', 'custom/tracker.js', 'GET'],
    ['/recorder.js', 'custom/tracker.js', 'HEAD'],
    ['/custom/tracker.js', 'custom/tracker.js', 'GET'],
    ['/custom/tracker.js', '/custom/tracker.js', 'HEAD'],
    ['/_next/static/tracker.js', '_next/static/tracker.js', 'GET'],
  ])('revalidates unversioned scripts: %s (%s, %s)', async (path, scriptPath, method) => {
    const { worker, upstreamFetch } = createWorker(
      getReadyGuide(undefined, undefined, { scriptPath }),
    );
    const response = await worker.fetch(
      new Request(`https://public.example.com/analytics${path}?v=1`, { method }),
    );
    const [url, options] = upstreamFetch.mock.calls[0];
    expect(url.href).toBe(`https://umami.example.com/analytics${path}?v=1`);
    expect(options).toMatchObject({ method, cache: 'no-cache', redirect: 'manual' });
    expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });

  test.each(['/_next/static/chunks/app-4a56bc.js', '/_next/static/css/12ab34.css'])(
    'honors upstream caching for hashed application assets: %s',
    async path => {
      const { worker, upstreamFetch } = createWorker(
        getReadyGuide(undefined, undefined, { scriptPath: 'custom/tracker.js' }),
      );
      const response = await worker.fetch(
        new Request(`https://public.example.com/analytics${path}`),
      );
      expect(upstreamFetch.mock.calls[0][1]).not.toHaveProperty('cache');
      expect(response.headers.get('Cache-Control')).toBe('public, max-age=3600');
      expect(response.headers.get('Set-Cookie')).toBeNull();
    },
  );

  test('preserves conditional script revalidation headers and an upstream 304', async () => {
    const { worker, upstreamFetch } = createWorker();
    upstreamFetch.mockResolvedValueOnce(
      new Response(null, {
        status: 304,
        headers: { ETag: '"script-version"', 'Cache-Control': 'no-cache' },
      }),
    );
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/script.js', {
        headers: { 'If-None-Match': '"script-version"' },
      }),
    );
    const options = upstreamFetch.mock.calls[0][1];
    expect(options.cache).toBe('no-cache');
    expect(options.headers.get('If-None-Match')).toBe('"script-version"');
    expect(response.status).toBe(304);
    expect(response.headers.get('ETag')).toBe('"script-version"');
    expect(response.headers.get('Cache-Control')).toBe('no-cache');
    expect(await response.text()).toBe('');
  });

  test.each([
    ['POST', {}],
    ['GET', { 'X-Umami-Website-Id': 'website-id' }],
  ])('keeps script-looking dynamic requests uncached: %s %j', async (method, headers) => {
    const { worker, upstreamFetch } = createWorker();
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/script.js', {
        method,
        headers,
        body: method === 'POST' ? '{}' : undefined,
      }),
    );
    expect(upstreamFetch.mock.calls[0][1].cache).toBe('no-store');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  test.each(['GET', 'POST'])(
    'keeps an overlapping script and collector uncached: %s',
    async method => {
      const guide = getReadyGuide(undefined, undefined, {
        collectPath: 'events.js',
        scriptPath: 'events.js',
      });
      const { worker, upstreamFetch } = createWorker(guide);
      const response = await worker.fetch(
        new Request('https://public.example.com/analytics/events.js', {
          method,
          body: method === 'POST' ? '{}' : undefined,
          headers: { Authorization: 'Bearer private' },
        }),
      );
      expect(upstreamFetch.mock.calls[0][1].cache).toBe('no-store');
      expect(upstreamFetch.mock.calls[0][1].headers.get('Authorization')).toBeNull();
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    },
  );

  test.each([
    'https://wrong.example.com/analytics/share/abcdefgh',
    'http://public.example.com/analytics/share/abcdefgh',
    'https://public.example.com/other/share/abcdefgh',
    'https://public.example.com/analytics-other/share/abcdefgh',
    'https://public.example.com/analytics/../api/send',
  ])('rejects requests outside the public origin and exact base path: %s', async url => {
    const { worker, upstreamFetch } = createWorker();
    expect((await worker.fetch(new Request(url))).status).toBe(404);
    expect(upstreamFetch).not.toHaveBeenCalled();
  });

  test('never lets a path, query parameter or forged Host choose a different upstream', async () => {
    const { worker, upstreamFetch } = createWorker();
    await worker.fetch(
      new Request(
        'https://public.example.com/analytics//evil.example/path?target=https://evil.example',
        {
          headers: { Host: 'evil.example', 'X-Forwarded-Host': 'evil.example' },
        },
      ),
    );
    const [url, options] = upstreamFetch.mock.calls[0];
    expect(url.origin).toBe('https://umami.example.com');
    expect(url.pathname).toBe('/analytics//evil.example/path');
    expect(options.headers.get('Host')).toBeNull();
    expect(options.headers.get('X-Forwarded-Host')).toBe('public.example.com');
  });

  test.each([301, 302, 303, 307, 308])(
    'preserves short-link redirect %s exactly without fetching its destination',
    async status => {
      const { worker, upstreamFetch } = createWorker();
      const destination = 'https://umami.example.com/analytics/share/example?kept=yes#section';
      upstreamFetch.mockResolvedValueOnce(
        new Response(null, { status, headers: { Location: destination } }),
      );
      const response = await worker.fetch(
        new Request('https://public.example.com/analytics/q/abcdefgh?utm_source=mail'),
      );
      expect(response.status).toBe(status);
      expect(response.headers.get('Location')).toBe(destination);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(upstreamFetch.mock.calls[0][0].search).toBe('?utm_source=mail');
      expect(upstreamFetch.mock.calls[0][1].redirect).toBe('manual');
      expect(upstreamFetch).toHaveBeenCalledOnce();
    },
  );

  test.each([
    'mailto:hello@example.com',
    'myapp://open/item?value=1',
    'https://destination.example/path',
  ])('preserves a saved link destination: %s', async destination => {
    const { worker, upstreamFetch } = createWorker();
    upstreamFetch.mockResolvedValueOnce(
      new Response(null, { status: 307, headers: { Location: destination } }),
    );
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/q/abcdefgh'),
    );
    expect(response.headers.get('Location')).toBe(destination);
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });

  test.each([
    [
      'https://umami.example.com/analytics/login?next=%2F#top',
      'https://public.example.com/analytics/login?next=%2F#top',
    ],
    ['/analytics/login', '/analytics/login'],
    ['https://other.example.com/login', 'https://other.example.com/login'],
  ])('rewrites only absolute internal app redirects: %s', async (location, expected) => {
    const { worker, upstreamFetch } = createWorker();
    upstreamFetch.mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { Location: location } }),
    );
    const response = await worker.fetch(new Request('https://public.example.com/analytics'));
    expect(response.headers.get('Location')).toBe(expected);
  });

  test.each([400, 401, 403, 404, 429, 500, 503])(
    'preserves upstream error %s and its response body',
    async status => {
      const { worker, upstreamFetch } = createWorker();
      upstreamFetch.mockResolvedValueOnce(
        new Response('{"error":"upstream"}', {
          status,
          headers: { 'Content-Type': 'application/json', 'Set-Cookie': 'secret=value' },
        }),
      );
      const response = await worker.fetch(
        new Request('https://public.example.com/analytics/api/share/missing'),
      );
      expect(response.status).toBe(status);
      expect(await response.text()).toBe('{"error":"upstream"}');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(response.headers.get('Set-Cookie')).toBeNull();
    },
  );

  test('returns a non-cacheable502 without retrying a network failure', async () => {
    const { worker, upstreamFetch } = createWorker();
    upstreamFetch.mockRejectedValueOnce(new Error('Network failure'));
    const response = await worker.fetch(
      new Request('https://public.example.com/analytics/api/send', { method: 'POST', body: '{}' }),
    );
    expect(response.status).toBe(502);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(upstreamFetch).toHaveBeenCalledOnce();
  });
});
