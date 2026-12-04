import { describe, expect, test } from 'vitest';
import { isValidPublicUrl, isValidTrackingUrl, PUBLIC_URL_MAX_LENGTH } from './public-url';

describe('complete tracking URL bases', () => {
  test.each([
    '',
    '   ',
    'https://example.com',
    'https://example.com/q',
    'https://pixel.example.com/p',
    'https://example.com/custom/tracking/',
    'https://example.com/encoded%20path',
    'http://localhost:3000/events',
    'http://[::1]:3000/p',
    ' HTTPS://EXAMPLE.COM/q/// ',
  ])('accepts an optional HTTP(S) endpoint: %s', value => {
    expect(isValidTrackingUrl(value)).toBe(true);
  });

  test('allows a tracking prefix independently of the application base path', () => {
    const endpoint = 'https://example.com/custom/links';
    expect(isValidTrackingUrl(endpoint)).toBe(true);
    expect(isValidPublicUrl(endpoint, '/analytics')).toBe(false);
  });

  test.each([
    'example.com/q',
    '//example.com/q',
    'https:example.com/q',
    'https:///example.com/q',
    'https://',
    'ftp://example.com/q',
    'javascript:alert(1)',
    'https://user:secret@example.com/q',
    'https://@example.com/q',
    'https://example.com/q?source=mail',
    'https://example.com/q?',
    'https://example.com/q#fragment',
    'https://example.com/q#',
    'https://example.com/with space',
    'https://example.com/with\ttab',
    'https://example.com/with\nnewline',
    'https://example.com/with\u0000control',
    'https://example.com/with\u007fcontrol',
    'https://example.com\\q',
  ])('rejects invalid or unsafe endpoint configuration: %s', value => {
    expect(isValidTrackingUrl(value)).toBe(false);
  });

  test('enforces the complete URL database length limit', () => {
    const origin = 'https://example.com/';
    const endpoint = `${origin}${'a'.repeat(PUBLIC_URL_MAX_LENGTH - origin.length)}`;
    expect(isValidTrackingUrl(endpoint)).toBe(true);
    expect(isValidTrackingUrl(`${endpoint}a`)).toBe(false);
  });
});
