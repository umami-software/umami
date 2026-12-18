import { expect, test } from 'vitest';
import { isSafeReturnUrl } from './return-url';

test('isSafeReturnUrl accepts same-origin relative paths', () => {
  expect(isSafeReturnUrl('/')).toBe(true);
  expect(isSafeReturnUrl('/dashboard')).toBe(true);
  expect(isSafeReturnUrl('/websites/123?tab=events')).toBe(true);
});

test('isSafeReturnUrl rejects absolute and protocol-relative urls', () => {
  expect(isSafeReturnUrl('https://evil.example')).toBe(false);
  expect(isSafeReturnUrl('//evil.example')).toBe(false);
  expect(isSafeReturnUrl('/\\evil.example')).toBe(false);
  expect(isSafeReturnUrl('dashboard')).toBe(false);
});

test('isSafeReturnUrl rejects control characters the URL parser strips', () => {
  // A tab between the two slashes is removed by URL parsing, which turns
  // the value into the protocol-relative //evil.example.
  expect(isSafeReturnUrl('/\t/evil.example')).toBe(false);
  expect(isSafeReturnUrl('/\n/evil.example')).toBe(false);
  expect(isSafeReturnUrl('/\r/evil.example')).toBe(false);
  expect(isSafeReturnUrl('/dashboard\u0000')).toBe(false);
});

test('isSafeReturnUrl rejects non-string values', () => {
  expect(isSafeReturnUrl(undefined)).toBe(false);
  expect(isSafeReturnUrl(null)).toBe(false);
  expect(isSafeReturnUrl(123)).toBe(false);
});
