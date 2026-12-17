import { describe, expect, it } from 'vitest';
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

  it.each(['192.168.1.5', '10.0.0.5', '127.0.0.1', '192.168.1.20', '255.249.200.9', '0.0.0.0'])(
    'accepts IPv4 address %s',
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
    '256.0.0.1',
    '192.168.01.5',
    '192.168.1.5:80',
    'example.5',
    'a'.repeat(64),
  ])('rejects invalid hostname %j', hostname => {
    expect(DOMAIN_REGEX.test(hostname)).toBe(false);
  });
});
