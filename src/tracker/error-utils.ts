// Shared by the browser collector and server. Keep this module dependency-free.
const sensitiveKey = /[\w-]*(?:password|secret|token|authorization|api[_-]?key|cookie)/.source;
const fieldValue = /"(?:\\.|[^"\\\r\n])*"?|'(?:\\.|[^'\\\r\n])*'?|[^\s,;]+/.source;
// Across lines, leave a stack frame or nested field for the next match.
const sensitiveField = new RegExp(
  String.raw`\b(${sensitiveKey})(["']?)\s*[:=](?:[ \t]*|\s*(?!at\s|["']?${sensitiveKey}["']?\s*[:=]))(${fieldValue})`,
  'gi',
);

export function scrubErrorText(value: string, limit = 2000): string {
  return value
    .replaceAll('\u0000', '') // Postgres rejects U+0000 in text
    .slice(0, limit)
    .replace(/https?:\/\/[^\s"'<>]+/gi, url => {
      try {
        const suffix = url.match(/(?::\d+:\d+)?\)?$/)?.[0] || '';
        const parsed = new URL(url.slice(0, url.length - suffix.length));
        return `${parsed.origin}${parsed.pathname}${suffix}`;
      } catch {
        return '[url]';
      }
    })
    .replace(/(^|[^\w.+-])[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '$1[email]')
    .replace(/\beyJ[\w-]+\.[\w-]+\.[\w-]+\b/g, '[token]')
    .replace(/\b((?:set-)?cookie)[ \t]*:[^\r\n]*/gi, '$1=[redacted]')
    .replace(/\b((?:proxy-)?authorization)[ \t]*:[^\r\n]*/gi, '$1=[redacted]')
    .replace(sensitiveField, (_, key, quote, raw) => {
      const delimiter = raw[0] === '"' || raw[0] === "'" ? raw[0] : '';
      return quote ? `${key}${quote}: ${delimiter}[redacted]${delimiter}` : `${key}=[redacted]`;
    })
    .slice(0, limit);
}

export function errorPagePath(value: string): string {
  try {
    return scrubErrorText(new URL(value, 'https://localhost').pathname, 500);
  } catch {
    return '/';
  }
}

export function scrubErrorTags(tags: Record<string, string> = {}): Record<string, string> {
  return Object.fromEntries(
    Object.entries(tags)
      .slice(0, 20)
      .filter(([key]) => !/password|secret|token|authorization|cookie|email|api.?key/i.test(key))
      .map(([key, value]) => [scrubErrorText(key, 50), scrubErrorText(String(value), 200)]),
  );
}
