import { expect, test } from 'vitest';
import { normalizeError } from './normalize';

// Postgres can't store U+0000, so one left in any field would lose the whole error.
test('removes NUL characters from every stored field', () => {
  const normalized = normalizeError({
    version: 1,
    website: '00000000-0000-4000-8000-000000000001',
    eventId: '00000000-0000-4000-8000-000000000004',
    timestamp: 0,
    name: 'Syntax\u0000Error',
    message: 'Unexpected token \u0000 in JSON',
    stack: 'at load\u0000 (https://example.com/app\u0000.js:1:2)',
    handled: false,
    url: 'https://example.com/file.php%00.jpg',
    release: '1.0\u0000',
    environment: 'production\u0000',
    tags: { 'pl\u0000an': 'pro\u0000' },
  });

  expect(JSON.stringify(normalized)).not.toContain('\\u0000');
  expect(normalized).toMatchObject({
    name: 'SyntaxError',
    message: 'Unexpected token  in JSON',
    tags: { plan: 'pro' },
  });
  expect(normalized.frames).toHaveLength(1);
});
