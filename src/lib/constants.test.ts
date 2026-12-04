import { afterEach, describe, expect, it, test, vi } from 'vitest';
import { DOMAIN_REGEX } from './constants';

describe('DOMAIN_REGEX', () => {
  it.each(['intranet', 'a', 'intranet-2', 'a'.repeat(63)])(
    'accepts single-label hostname %s',
    hostname => {
      expect(DOMAIN_REGEX.test(hostname)).toBe(true);
    },
  );

  it.each(['intranet.example', 'localhost', 'localhost:3000'])(
    'continues to accept %s',
    hostname => {
      expect(DOMAIN_REGEX.test(hostname)).toBe(true);
    },
  );

  it.each([
    '',
    'Intranet',
    'https://intranet',
    'intranet/path',
    'intranet:3000',
    '-intranet',
    'intranet-',
    'intra_net',
    'intra net',
    'a'.repeat(64),
  ])('rejects invalid hostname %j', hostname => {
    expect(DOMAIN_REGEX.test(hostname)).toBe(false);
  });
});

describe('collection URLs', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test.each([undefined, '', '/analytics'])(
    'respects the configured base path %s',
    async basePath => {
      vi.resetModules();
      vi.stubEnv('basePath', basePath);

      const { LINKS_URL, PIXELS_URL } = await import('./constants');

      expect(PIXELS_URL).toBe(`${window.location.origin}${basePath || ''}/p`);
      expect(LINKS_URL).toBe(`${window.location.origin}${basePath || ''}/q`);
    },
  );
});
