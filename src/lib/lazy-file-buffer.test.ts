import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test, vi } from 'vitest';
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

afterAll(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('openLazyFileBuffer', () => {
  test('is accepted as a Buffer', () => {
    const buffer = openLazyFileBuffer(file);

    expect(Buffer.isBuffer(buffer)).toBe(true);
    expect(buffer.length).toBe(SIZE);
  });

  test('reads the same bytes as the file', () => {
    const buffer = openLazyFileBuffer(file);

    for (const offset of [0, 1, PAGE_SIZE - 1, PAGE_SIZE, PAGE_SIZE * 2 + 17, SIZE - 1]) {
      expect(buffer[offset]).toBe(data[offset]);
    }

    expect(buffer[SIZE]).toBeUndefined();
  });

  test('reads values across page boundaries', () => {
    const buffer = openLazyFileBuffer(file);
    const offset = PAGE_SIZE * 2 - 3;

    expect(buffer.readUInt32BE(offset)).toBe(data.readUInt32BE(offset));
    expect(buffer.readUIntBE(offset, 3)).toBe(data.readUIntBE(offset, 3));
    expect(buffer.readUInt16BE(PAGE_SIZE - 1)).toBe(data.readUInt16BE(PAGE_SIZE - 1));
    expect(buffer.readDoubleBE(PAGE_SIZE * 3 - 4)).toBe(data.readDoubleBE(PAGE_SIZE * 3 - 4));
    expect(buffer.readInt32BE(SIZE - 4)).toBe(data.readInt32BE(SIZE - 4));
    expect(buffer.readUInt8(SIZE - 1)).toBe(data.readUInt8(SIZE - 1));
  });

  test('reads ranges', () => {
    const buffer = openLazyFileBuffer(file);
    const start = PAGE_SIZE - 5;

    expect(buffer.toString('utf8', start, start + 11)).toBe('hello world');
    expect(buffer.subarray(start, start + 11).toString('utf8')).toBe('hello world');
    expect(Buffer.compare(buffer.slice(-200), data.subarray(-200))).toBe(0);
    expect(Buffer.compare(buffer.subarray(PAGE_SIZE * 2), data.subarray(PAGE_SIZE * 2))).toBe(0);
  });

  test('loads the whole file for other methods', () => {
    const buffer = openLazyFileBuffer(file);

    expect(buffer.equals(data)).toBe(true);
    expect(buffer.indexOf('hello world')).toBe(PAGE_SIZE - 5);
  });

  test('only reads the pages that are accessed', () => {
    const readSync = vi.spyOn(fs, 'readSync');
    const buffer = openLazyFileBuffer(file);

    buffer.readUInt32BE(PAGE_SIZE * 2 + 10);
    void buffer[PAGE_SIZE * 2 + 20];

    expect(readSync).toHaveBeenCalledTimes(1);

    const [, , , length, position] = readSync.mock.calls[0] as unknown[];

    expect(length).toBe(PAGE_SIZE);
    expect(position).toBe(PAGE_SIZE * 2);

    readSync.mockRestore();
  });

  test('is read-only', () => {
    const buffer = openLazyFileBuffer(file);

    expect(() => {
      buffer[0] = 1;
    }).toThrow(TypeError);
  });
});
