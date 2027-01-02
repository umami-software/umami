import { describe, expect, it } from 'vitest';
import { DOMAIN_REGEX } from './constants';

describe('DOMAIN_REGEX', () => {
  it.each(['intranet', 'a', 'intranet-2', 'a'.repeat(63)])(
    'accepts single-label hostname %s',
    hostname => {
      expect(DOMAIN_REGEX.test(hostname)).toBe(true);
    },
  );

  it.each(['192.168.1.5', '10.0.0.5', '127.0.0.1', '192.168.1.20', '0.0.0.0', '255.255.255.255'])(
    'accepts IPv4 address %s',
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
    '256.168.1.5',
    '192.168.1.256',
    '999.999.999.999',
    '192.168.1',
    '192.168.1.5.6',
    '01.2.3.4',
  ])('rejects invalid hostname %j', hostname => {
    expect(DOMAIN_REGEX.test(hostname)).toBe(false);
  });

  // Validation runs on the server, so rejecting a domain must stay fast for any input.
  it('rejects a long run of dashes quickly', () => {
    const start = performance.now();

    expect(DOMAIN_REGEX.test(`${'-'.repeat(40)}.`)).toBe(false);
    expect(performance.now() - start).toBeLessThan(100);
  });
});
