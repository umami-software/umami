import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import maxmind from 'maxmind';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { writeMmdb } from '@/test/mmdb';
import { openGeoDatabase } from './detect';
import { openLazyFileBuffer } from './lazy-file-buffer';

const PAGE_SIZE = 64 * 1024;
const SIZE = PAGE_SIZE * 3 + 123;

let dir: string;
let file: string;
let data: Buffer;

beforeAll(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lazy-file-buffer-'));
  file = path.join(dir, 'data.bin');
  data = Buffer.alloc(SIZE);

  for (let i = 0; i < SIZE; i++) {
    data[i] = (i * 31 + 7) & 0xff;
  }

  data.write('hello world', PAGE_SIZE - 5, 'utf8');
  fs.writeFileSync(file, data);
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('openLazyFileBuffer', () => {
  test('is accepted as a Buffer', () => {
    const buffer = openLazyFileBuffer(file).buffer;

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBe(SIZE);
  });

  test('reads the same bytes as the file', () => {
    const buffer = openLazyFileBuffer(file).buffer;

    for (const offset of [0, 1, PAGE_SIZE - 1, PAGE_SIZE, PAGE_SIZE * 2 + 17, SIZE - 1]) {
      expect(buffer[offset]).toBe(data[offset]);
    }

    expect(buffer[SIZE]).toBeUndefined();
  });

  test('reads values across page boundaries', () => {
    const buffer = openLazyFileBuffer(file).buffer;
    const offset = PAGE_SIZE * 2 - 3;

    expect(buffer.readUInt32BE(offset)).toBe(data.readUInt32BE(offset));
    expect(buffer.readUIntBE(offset, 3)).toBe(data.readUIntBE(offset, 3));
    expect(buffer.readUInt16BE(PAGE_SIZE - 1)).toBe(data.readUInt16BE(PAGE_SIZE - 1));
    expect(buffer.readDoubleBE(PAGE_SIZE * 3 - 4)).toBe(data.readDoubleBE(PAGE_SIZE * 3 - 4));
    expect(buffer.readInt32BE(SIZE - 4)).toBe(data.readInt32BE(SIZE - 4));
    expect(buffer.readUInt8(SIZE - 1)).toBe(data.readUInt8(SIZE - 1));
  });

  test('reads ranges', () => {
    const buffer = openLazyFileBuffer(file).buffer;
    const start = PAGE_SIZE - 5;

    expect(buffer.toString('utf8', start, start + 11)).toBe('hello world');
    expect(buffer.subarray(start, start + 11).toString('utf8')).toBe('hello world');
    expect(Buffer.compare(buffer.slice(-200), data.subarray(-200))).toBe(0);
    expect(Buffer.compare(buffer.subarray(PAGE_SIZE * 2), data.subarray(PAGE_SIZE * 2))).toBe(0);
  });

  test('loads the whole file for other methods', () => {
    const buffer = openLazyFileBuffer(file).buffer;

    expect(buffer.equals(data)).toBe(true);
    expect(buffer.indexOf('hello world')).toBe(PAGE_SIZE - 5);
  });

  test('only reads the pages that are accessed', () => {
    const readSync = vi.spyOn(fs, 'readSync');
    const buffer = openLazyFileBuffer(file).buffer;

    buffer.readUInt32BE(PAGE_SIZE * 2 + 10);
    void buffer[PAGE_SIZE * 2 + 20];

    expect(readSync).toHaveBeenCalledTimes(1);

    const [, , , length, position] = readSync.mock.calls[0] as unknown[];

    expect(length).toBe(PAGE_SIZE);
    expect(position).toBe(PAGE_SIZE * 2);
  });

  test('is read-only', () => {
    const buffer = openLazyFileBuffer(file).buffer;

    expect(() => {
      buffer[0] = 1;
    }).toThrow(TypeError);
  });

  test('closes an empty file right away', () => {
    const empty = path.join(dir, 'empty.bin');
    fs.writeFileSync(empty, '');
    const closeSync = vi.spyOn(fs, 'closeSync');

    const { buffer } = openLazyFileBuffer(empty);

    expect(buffer.length).toBe(0);
    expect(closeSync).toHaveBeenCalledTimes(1);
  });

  test('closes the file once every page is loaded', () => {
    const closeSync = vi.spyOn(fs, 'closeSync');
    const { buffer } = openLazyFileBuffer(file);

    void buffer[0];
    expect(closeSync).not.toHaveBeenCalled();

    expect(buffer.equals(data)).toBe(true);
    expect(closeSync).toHaveBeenCalledTimes(1);
  });

  test('close() closes the file once and stops further reads', () => {
    const closeSync = vi.spyOn(fs, 'closeSync');
    const { buffer, close } = openLazyFileBuffer(file);

    void buffer[0];
    close();
    close();

    expect(closeSync).toHaveBeenCalledTimes(1);
    expect(buffer[1]).toBe(data[1]);
    expect(() => buffer[PAGE_SIZE * 2]).toThrow('has been closed');
  });
});

describe('openGeoDatabase', () => {
  const networks = [
    {
      network: '81.2.69.0/24',
      data: {
        city: { names: { en: 'London' } },
        country: { iso_code: 'GB', names: { en: 'United Kingdom' } },
        subdivisions: [{ iso_code: 'ENG', names: { en: 'England' } }],
        location: { latitude: 51.5142, longitude: -0.0931 },
      },
    },
    {
      network: '8.8.0.0/16',
      data: { country: { iso_code: 'US', names: { en: 'United States' } } },
    },
    {
      network: '2001:db8::/32',
      data: {
        city: { names: { en: 'Berlin' } },
        country: { iso_code: 'DE', names: { en: 'Germany' } },
        subdivisions: [{ iso_code: 'BE' }],
      },
    },
  ];

  const ips = [
    '81.2.69.142',
    '81.2.69.1',
    '8.8.8.8',
    '8.8.255.255',
    '2001:db8::1',
    '2001:db8:ffff::abcd',
    '1.1.1.1',
    '2001:db9::1',
  ];

  test('returns the same results as maxmind.open()', async () => {
    const mmdb = path.join(dir, 'geo.mmdb');
    fs.writeFileSync(mmdb, writeMmdb(networks));

    const expected = await maxmind.open(mmdb);
    const reader = openGeoDatabase(mmdb);

    for (const ip of ips) {
      expect(reader.get(ip)).toEqual(expected.get(ip));
    }

    expect(reader.get('81.2.69.142')?.city?.names?.en).toBe('London');
    expect(reader.get('2001:db8::1')?.country?.iso_code).toBe('DE');
    expect(reader.get('1.1.1.1')).toBeNull();
  });

  test('only reads the pages lookups need', () => {
    const mmdb = path.join(dir, 'geo-padded.mmdb');
    const padding = PAGE_SIZE * 8;
    fs.writeFileSync(mmdb, writeMmdb(networks, { padding }));

    const readSync = vi.spyOn(fs, 'readSync');
    const reader = openGeoDatabase(mmdb);

    for (const ip of ips) {
      reader.get(ip);
    }

    const pages = new Set(readSync.mock.calls.map(call => (call as unknown[])[4] as number));
    const lastPage = Math.floor((fs.statSync(mmdb).size - 1) / PAGE_SIZE) * PAGE_SIZE;

    // The search tree and records at the start, and the metadata at the end. None of the
    // padding in between is read.
    expect(pages).toContain(0);
    expect(pages).toContain(lastPage);
    expect(pages.size).toBeLessThanOrEqual(3);
  });

  test('closes the file when it is not a valid database', () => {
    const closeSync = vi.spyOn(fs, 'closeSync');

    for (const [name, contents] of [
      ['empty.mmdb', ''],
      ['invalid.mmdb', 'not a maxmind database'],
      // Fails after reading only the metadata page, so the file is still open.
      [
        'unsupported.mmdb',
        writeMmdb(networks, { padding: PAGE_SIZE * 8, metadata: { record_size: 25 } }),
      ],
    ] as const) {
      const invalid = path.join(dir, name);
      fs.writeFileSync(invalid, contents);
      closeSync.mockClear();

      expect(() => openGeoDatabase(invalid)).toThrow();
      expect(closeSync).toHaveBeenCalledTimes(1);
    }
  });
});
