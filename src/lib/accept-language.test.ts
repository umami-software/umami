import { describe, expect, test } from 'vitest';
import { getPreferredLanguage } from './accept-language';

describe('getPreferredLanguage', () => {
  test.each([
    ['de-DE,de;q=0.9,en;q=0.8', 'de-DE'],
    ['en;q=0.5, fr-CH, fr;q=0.9', 'fr-CH'],
    ['zh-Hant-TW', 'zh-Hant-TW'],
    ['*, nl;q=0.5', 'nl'],
    ['es;q=0, pt', 'pt'],
  ])('%s -> %s', (header, expected) => {
    expect(getPreferredLanguage(header)).toBe(expected);
  });

  test.each([undefined, null, '', '*', '<script>', 'de;q=abc'])('%s has no language', header => {
    expect(getPreferredLanguage(header)).toBeUndefined();
  });
});
