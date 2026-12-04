import { describe, expect, test } from 'vitest';
import { isValidPixelUrl, normalizePixelUrl, PIXEL_URL_MAX_LENGTH } from './pixel-url';

describe('pixel URL preferences', () => {
  test.each([
    '',
    '   ',
    'https://pixel.example.com/p',
    'https://pixel.example.com',
    'https://example.com/analytics/p/',
    'http://localhost:3000/analytics/p',
    'http://[::1]:3000/p',
  ])('accepts an optional HTTP(S) base URL: %s', value => {
    expect(isValidPixelUrl(value)).toBe(true);
  });

  test.each([
    'pixel.example.com/p',
    '//pixel.example.com/p',
    'https:pixel.example.com/p',
    'https:///pixel.example.com/p',
    'https://',
    'javascript:alert(1)',
    'data:text/html,pixel',
    'ftp://pixel.example.com/p',
    'https://user:password@pixel.example.com/p',
    'https://@pixel.example.com/p',
    'https://pixel.example.com/p?campaign=test',
    'https://pixel.example.com/p?',
    'https://pixel.example.com/p#pixel',
    'https://pixel.example.com/p#',
    'https://pixel.example.com/with space/p',
    'https://pixel.example.com/with\ttab/p',
    'https://pixel.example.com/with\nnewline/p',
    'https://pixel.example.com\\p',
  ])('rejects an invalid or ambiguous base URL: %s', value => {
    expect(isValidPixelUrl(value)).toBe(false);
  });

  test('limits the base URL to the database column length', () => {
    const prefix = 'https://pixel.example.com/';
    const value = prefix + 'p'.repeat(PIXEL_URL_MAX_LENGTH - prefix.length);

    expect(isValidPixelUrl(value)).toBe(true);
    expect(isValidPixelUrl(`${value}p`)).toBe(false);
  });

  test('normalizes surrounding whitespace and trailing slashes without losing path prefixes', () => {
    expect(normalizePixelUrl(' https://pixel.example.com/analytics/p/// ')).toBe(
      'https://pixel.example.com/analytics/p',
    );
    expect(normalizePixelUrl('https://pixel.example.com/')).toBe('https://pixel.example.com');
  });

  test.each([null, '', '   '])('clears the preference for %s', value => {
    expect(normalizePixelUrl(value)).toBeNull();
  });
});
