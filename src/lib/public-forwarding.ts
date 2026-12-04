import { isValidPublicUrl, normalizePublicUrl } from './public-url';

export type PublicForwardingGuide =
  | {
      status:
        | 'empty'
        | 'invalid-public-url'
        | 'invalid-collector-url'
        | 'unsupported-path'
        | 'path-mismatch'
        | 'overlapping-paths'
        | 'same-url';
    }
  | {
      status: 'ready';
      scope: 'app' | 'link' | 'pixel';
      publicBaseUrl: string;
      collectorBaseUrl: string;
      publicHostname: string;
      publicPath: string;
      collectorPath: string;
      sourcePattern: string;
      destinationPattern: string;
      nginxConfig: string;
      cloudflareWorker: string;
      cloudflareRoutes: string[] | null;
    };

interface ForwardingOptions {
  scriptPath?: string;
  collectPath?: string;
}

function parseBaseUrl(value: string) {
  const normalized = normalizePublicUrl(value);
  if (!normalized) return null;

  try {
    const url = new URL(normalized);
    if (!isValidPublicUrl(normalized, url.pathname)) return null;
    if (
      !url.hostname.startsWith('[') &&
      !url.hostname.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))
    ) {
      return null;
    }
    return url;
  } catch {
    return null;
  }
}

function hasSupportedPath(path: string) {
  // Nginx matches a decoded URI; encoded separators and special characters need
  // an installation-specific configuration instead of these generated examples.
  return /^(?:\/[a-zA-Z0-9._~-]+)*\/?$/.test(path);
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function relativePath(value: string | undefined, fallback: string) {
  const path = `/${value?.replace(/^\/+/, '') || fallback}`;
  return hasSupportedPath(path) && !path.split('/').some(part => part === '.' || part === '..')
    ? path
    : `/${fallback}`;
}

export function getPublicForwardingGuide(
  publicBaseUrl: string,
  collectorBaseUrl: string,
  options: ForwardingOptions = {},
): PublicForwardingGuide {
  if (!publicBaseUrl.trim()) return { status: 'empty' };
  const publicUrl = parseBaseUrl(publicBaseUrl);
  if (!publicUrl) return { status: 'invalid-public-url' };
  const collectorUrl = parseBaseUrl(collectorBaseUrl);
  if (!collectorUrl) return { status: 'invalid-collector-url' };
  if (!hasSupportedPath(publicUrl.pathname) || !hasSupportedPath(collectorUrl.pathname)) {
    return { status: 'unsupported-path' };
  }

  const publicPath = publicUrl.pathname.replace(/\/+$/, '');
  const collectorPath = collectorUrl.pathname.replace(/\/+$/, '');
  if (publicPath !== collectorPath) return { status: 'path-mismatch' };
  if (publicUrl.origin === collectorUrl.origin) return { status: 'same-url' };

  const publicBase = `${publicUrl.origin}${publicPath}`;
  const collectorBase = `${collectorUrl.origin}${collectorPath}`;
  const collectorPattern = `^(?:/[pq]/[^/]+/?|/api/(?:send|batch|record)/?|/api/websites/[^/]+/recorder/?|${escapeRegex(relativePath(options.collectPath, 'api/send'))}/?)$`;
  const scriptPattern = `^(?:/script\\.js|/recorder\\.js|${escapeRegex(relativePath(options.scriptPath, 'script.js'))})$`;
  const staticPattern = `^(?:/_next/static/|${scriptPattern.slice(1)})`;
  const hasCloudflareHostname =
    !publicUrl.port &&
    publicUrl.hostname !== collectorUrl.hostname &&
    publicUrl.hostname.includes('.') &&
    !/^[\d.]+$/.test(publicUrl.hostname) &&
    !publicUrl.hostname.startsWith('[');

  return {
    status: 'ready',
    scope: 'app',
    publicBaseUrl: publicBase,
    collectorBaseUrl: collectorBase,
    publicHostname: publicUrl.hostname,
    publicPath,
    collectorPath,
    sourcePattern: `${publicBase}/{path}`,
    destinationPattern: `${collectorBase}/{path}`,
    nginxConfig: createNginxConfig(
      publicPath,
      publicUrl.host,
      collectorUrl,
      collectorPattern,
      staticPattern,
    ),
    cloudflareWorker: createCloudflareWorker(
      publicBase,
      collectorBase,
      collectorPattern,
      scriptPattern,
    ),
    cloudflareRoutes: hasCloudflareHostname ? [`${publicUrl.origin}/*`] : null,
  };
}

export function getTrackingForwardingGuide(
  type: 'link' | 'pixel',
  publicEndpoint: string,
  collectorBaseUrl: string,
): PublicForwardingGuide {
  if (!publicEndpoint.trim()) return { status: 'empty' };
  const publicUrl = parseBaseUrl(publicEndpoint);
  if (!publicUrl) return { status: 'invalid-public-url' };
  const collectorUrl = parseBaseUrl(collectorBaseUrl);
  if (!collectorUrl) return { status: 'invalid-collector-url' };
  if (!hasSupportedPath(publicUrl.pathname) || !hasSupportedPath(collectorUrl.pathname)) {
    return { status: 'unsupported-path' };
  }

  const publicPath = publicUrl.pathname.replace(/\/+$/, '');
  const collectorPath = `${collectorUrl.pathname.replace(/\/+$/, '')}/${type === 'link' ? 'q' : 'p'}`;
  const publicBase = `${publicUrl.origin}${publicPath}`;
  const collectorBase = `${collectorUrl.origin}${collectorPath}`;
  if (publicUrl.origin === collectorUrl.origin) {
    if (publicPath === collectorPath) return { status: 'same-url' };
    if (collectorPath.startsWith(`${publicPath}/`) || publicPath.startsWith(`${collectorPath}/`)) {
      return { status: 'overlapping-paths' };
    }
  }

  const hasCloudflareHostname =
    !publicUrl.port &&
    publicUrl.hostname.includes('.') &&
    !/^[\d.]+$/.test(publicUrl.hostname) &&
    !publicUrl.hostname.startsWith('[');

  return {
    status: 'ready',
    scope: type,
    publicBaseUrl: publicBase,
    collectorBaseUrl: collectorBase,
    publicHostname: publicUrl.hostname,
    publicPath,
    collectorPath,
    sourcePattern: `${publicBase}/{slug}`,
    destinationPattern: `${collectorBase}/{slug}`,
    nginxConfig: createTrackingNginxConfig(publicPath, publicUrl.host, collectorUrl, collectorPath),
    cloudflareWorker: createTrackingCloudflareWorker(publicBase, collectorBase),
    cloudflareRoutes: hasCloudflareHostname ? [`${publicBase}/*`] : null,
  };
}

function createTrackingNginxConfig(
  publicPath: string,
  publicHost: string,
  collectorUrl: URL,
  collectorPath: string,
) {
  const tls =
    collectorUrl.protocol === 'https:'
      ? `
    proxy_ssl_server_name on;
    proxy_ssl_verify on;
    proxy_ssl_verify_depth 3;
    # Adjust the CA bundle path for your operating system.
    proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;`
      : '';

  return `# Add this location to the public hostname's existing server block.
# Retain its listen/TLS settings and other website locations.
# A root endpoint requires a dedicated hostname.
location ^~ ${publicPath}/ {
    # Matching trailing slashes replace only the configured path prefix.
    proxy_pass ${collectorUrl.origin}${collectorPath}/;
    proxy_http_version 1.1;
    proxy_set_header Host $proxy_host;
    proxy_set_header Connection "";
    proxy_set_header Cookie "";
    proxy_set_header Authorization "";
    proxy_set_header X-Forwarded-Host ${JSON.stringify(publicHost)};
    proxy_set_header X-Forwarded-Proto $scheme;
    # Behind another proxy, configure trusted real_ip sources first.
    proxy_set_header X-Umami-Client-IP "";
    proxy_set_header True-Client-IP $remote_addr;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header Cache-Control "no-cache";${tls}

    proxy_next_upstream off;
    proxy_intercept_errors off;
    proxy_cache off;
    proxy_ignore_headers X-Accel-Redirect;
    proxy_hide_header Set-Cookie;
    # Preserve the link's saved destination, including external/custom URLs.
    proxy_redirect off;
    # This replaces inherited add_header directives; retain required headers here.
    add_header Cache-Control "no-store" always;
}`;
}

function createTrackingCloudflareWorker(publicBase: string, collectorBase: string) {
  return `const PUBLIC_URL = new URL(${JSON.stringify(publicBase)});
const UMAMI_URL = new URL(${JSON.stringify(collectorBase)});
const PUBLIC_PATH = PUBLIC_URL.pathname.replace(/\\/+$/, "");
const UPSTREAM_PATH = UMAMI_URL.pathname.replace(/\\/+$/, "");

function failure(status) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== PUBLIC_URL.origin || !url.pathname.startsWith(PUBLIC_PATH + "/")) {
      return failure(404);
    }
    const suffix = url.pathname.slice(PUBLIC_PATH.length);
    if (!/^\\/[^/]+\\/?$/.test(suffix)) return failure(404);

    // The request can supply a slug and query, never the upstream origin or prefix.
    const target = new URL(UMAMI_URL);
    target.pathname = UPSTREAM_PATH + suffix;
    target.search = url.search;
    const headers = new Headers(request.headers);
    for (const name of [
      "Host", "Cookie", "Authorization", "X-Umami-Client-IP", "True-Client-IP",
      "CF-Connecting-IP", "Fastly-Client-IP", "X-Nf-Client-Connection-Ip",
      "DO-Connecting-IP", "X-Real-IP", "X-Appengine-User-IP", "X-Forwarded-For",
      "Forwarded", "X-Client-IP", "X-Cluster-Client-IP", "X-Forwarded",
    ]) {
      headers.delete(name);
    }
    headers.set("X-Forwarded-Host", PUBLIC_URL.host);
    headers.set("X-Forwarded-Proto", PUBLIC_URL.protocol.slice(0, -1));
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (clientIp) {
      headers.set("True-Client-IP", clientIp);
      headers.set("X-Real-IP", clientIp);
      headers.set("X-Forwarded-For", clientIp);
    }

    try {
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: /^(GET|HEAD)$/.test(request.method) ? undefined : request.body,
        redirect: "manual",
        cache: "no-store",
      });
      const responseHeaders = new Headers(response.headers);
      responseHeaders.delete("Set-Cookie");
      responseHeaders.set("Cache-Control", "no-store");
      // Return Umami's redirect without following or rewriting its destination.
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch {
      return failure(502);
    }
  },
};`;
}

function createNginxConfig(
  basePath: string,
  publicHost: string,
  collectorUrl: URL,
  collectorPattern: string,
  staticPattern: string,
) {
  const location = basePath ? `~ ${JSON.stringify(`^${escapeRegex(basePath)}(?:/|$)`)}` : '/';
  const prefixed = (pattern: string) =>
    JSON.stringify(`^${escapeRegex(basePath)}${pattern.slice(1)}`);
  const tls =
    collectorUrl.protocol === 'https:'
      ? `
    proxy_ssl_server_name on;
    proxy_ssl_verify on;
    proxy_ssl_verify_depth 3;
    # Adjust the CA bundle path for your operating system.
    proxy_ssl_trusted_certificate /etc/ssl/certs/ca-certificates.crt;`
      : '';

  return `# Add to a dedicated public hostname's server block; retain its TLS settings.
# The public path must match Umami's BASE_PATH. All app paths are proxied.
location ${location} {
    set $umami_authorization $http_authorization;
    set $umami_cache_control "no-store";
    if ($uri ~ ${prefixed(staticPattern)}) { set $umami_cache_control ""; }
    if ($request_method !~ ^(GET|HEAD)$) { set $umami_cache_control "no-store"; }
    if ($uri ~ ${prefixed(collectorPattern)}) {
        set $umami_authorization "";
        set $umami_cache_control "no-store";
    }
    if ($http_x_umami_website_id != "") {
        set $umami_authorization "";
        set $umami_cache_control "no-store";
    }
    if ($http_x_umami_cache != "") {
        set $umami_authorization "";
        set $umami_cache_control "no-store";
    }

    # No URI suffix: preserve the existing BASE_PATH and query string.
    proxy_pass ${collectorUrl.origin};
    proxy_http_version 1.1;
    proxy_set_header Host $proxy_host;
    proxy_set_header Connection "";
    proxy_set_header Cookie "";
    proxy_set_header Authorization $umami_authorization;
    proxy_set_header X-Forwarded-Host ${JSON.stringify(publicHost)};
    proxy_set_header X-Forwarded-Proto $scheme;
    # Behind another proxy, configure trusted real_ip sources first.
    proxy_set_header X-Umami-Client-IP "";
    proxy_set_header True-Client-IP $remote_addr;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header Cache-Control "no-cache";${tls}

    proxy_next_upstream off;
    proxy_intercept_errors off;
    proxy_cache off;
    proxy_ignore_headers X-Accel-Redirect;
    proxy_hide_header Set-Cookie;
    # Preserve all redirects, including saved short-link destinations.
    proxy_redirect off;
    # This add_header replaces inherited server-level add_header directives.
    # Copy required ones (such as Strict-Transport-Security) into this location.
    add_header Cache-Control $umami_cache_control always;
}`;
}

function createCloudflareWorker(
  publicBase: string,
  collectorBase: string,
  collectorPattern: string,
  scriptPattern: string,
) {
  return `const PUBLIC_URL = new URL(${JSON.stringify(publicBase)});
const UMAMI_URL = new URL(${JSON.stringify(collectorBase)});
const BASE_PATH = PUBLIC_URL.pathname.replace(/\\/+$/, "");
const COLLECTOR_PATH = new RegExp(${JSON.stringify(collectorPattern)});
const SCRIPT_PATH = new RegExp(${JSON.stringify(scriptPattern)});

function failure(status) {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.origin !== PUBLIC_URL.origin ||
        (url.pathname !== BASE_PATH && !url.pathname.startsWith(BASE_PATH + "/"))) {
      return failure(404);
    }

    // Change only the origin; request paths and queries never choose the upstream.
    const target = new URL(UMAMI_URL);
    target.pathname = url.pathname;
    target.search = url.search;
    const path = url.pathname.slice(BASE_PATH.length);
    const isCollector = COLLECTOR_PATH.test(path) ||
      !!request.headers.get("x-umami-website-id") || !!request.headers.get("x-umami-cache");
    const isScript = SCRIPT_PATH.test(path);
    const isStatic = !isCollector && /^(GET|HEAD)$/.test(request.method) &&
      (isScript || path.startsWith("/_next/static/"));
    // Script URLs are unversioned; revalidate them after an Umami upgrade.
    const cache = !isStatic ? "no-store" : isScript ? "no-cache" : undefined;
    const headers = new Headers(request.headers);
    for (const name of [
      "Host", "Cookie", "X-Umami-Client-IP", "True-Client-IP", "CF-Connecting-IP",
      "Fastly-Client-IP", "X-Nf-Client-Connection-Ip", "DO-Connecting-IP",
      "X-Real-IP", "X-Appengine-User-IP", "X-Forwarded-For", "Forwarded",
      "X-Client-IP", "X-Cluster-Client-IP", "X-Forwarded",
    ]) {
      headers.delete(name);
    }
    if (isCollector) headers.delete("Authorization");
    headers.set("X-Forwarded-Host", PUBLIC_URL.host);
    headers.set("X-Forwarded-Proto", PUBLIC_URL.protocol.slice(0, -1));
    // Use Cloudflare's edge address, never an incoming proxy chain.
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (clientIp) {
      headers.set("True-Client-IP", clientIp);
      headers.set("X-Real-IP", clientIp);
      headers.set("X-Forwarded-For", clientIp);
    }

    try {
      // Do not apply CDN rules that force caching to the app or collectors.
      const response = await fetch(target, {
        method: request.method,
        headers,
        body: /^(GET|HEAD)$/.test(request.method) ? undefined : request.body,
        redirect: "manual",
        ...(cache ? { cache } : {}),
      });
      const responseHeaders = new Headers(response.headers);
      responseHeaders.delete("Set-Cookie");
      if (!isStatic) responseHeaders.set("Cache-Control", "no-store");

      // Keep saved short-link destinations exactly as Umami returned them.
      const location = responseHeaders.get("Location");
      if (location && !/^\\/q\\/[^/]+\\/?$/.test(path)) {
        const destination = new URL(location, target);
        if (destination.origin === UMAMI_URL.origin && /^https?:\\/\\//i.test(location)) {
          responseHeaders.set("Location", PUBLIC_URL.origin + destination.pathname + destination.search + destination.hash);
        }
      }
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: responseHeaders,
      });
    } catch {
      return failure(502);
    }
  },
};`;
}
