import fs from 'node:fs';

const PAGE_SIZE = 64 * 1024;

function resolveIndex(value: unknown, fallback: number, size: number) {
  if (value === undefined) {
    return fallback;
  }

  const index = Math.trunc(Number(value)) || 0;

  return Math.min(Math.max(index < 0 ? size + index : index, 0), size);
}

export interface LazyFileBuffer {
  buffer: Buffer;
  /** Closes the underlying file. Reading a page that has not been loaded yet will then throw. */
  close: () => void;
}

/**
 * Opens a file as a read-only Buffer whose contents are read from disk on first access,
 * one page at a time, instead of all at once.
 *
 * This is used for the GeoLite2 database: `maxmind.open()` reads the whole ~50 MB file into
 * memory, but a lookup only touches a handful of pages, so a typical instance never needs
 * most of it. The backing buffer comes from `Buffer.alloc()`, which for large sizes maps
 * fresh zero pages that take no memory until they are written.
 */
export function openLazyFileBuffer(filePath: string): LazyFileBuffer {
  const fd = fs.openSync(filePath, 'r');
  let closed = false;

  const close = () => {
    if (!closed) {
      closed = true;
      fs.closeSync(fd);
    }
  };

  let size: number;

  try {
    size = fs.fstatSync(fd).size;
  } catch (e) {
    close();
    throw e;
  }

  const buffer = Buffer.alloc(size);
  const loaded = new Uint8Array(Math.ceil(size / PAGE_SIZE));
  let remaining = loaded.length;

  // Nothing to read, e.g. an empty file.
  if (remaining === 0) {
    close();
  }

  const readPage = (page: number) => {
    if (closed) {
      throw new Error(`Cannot read ${filePath}: the file has been closed.`);
    }

    const position = page * PAGE_SIZE;
    const length = Math.min(PAGE_SIZE, size - position);
    let read = 0;

    while (read < length) {
      const bytes = fs.readSync(fd, buffer, position + read, length - read, position + read);

      if (bytes === 0) {
        throw new Error(`Unexpected end of file while reading ${filePath}.`);
      }

      read += bytes;
    }

    loaded[page] = 1;

    // Every page is in memory, so the file is no longer needed.
    if (--remaining === 0) {
      close();
    }
  };

  // Makes sure bytes [start, end) have been read from disk.
  const load = (start: number, end: number) => {
    const first = Math.max(Math.floor(start / PAGE_SIZE), 0);
    const last = Math.min(Math.ceil(end / PAGE_SIZE), loaded.length);

    for (let page = first; page < last; page++) {
      if (!loaded[page]) {
        readPage(page);
      }
    }
  };

  // Fast path for the small reads that make up almost every lookup.
  const loadAt = (offset: number, length: number) => {
    const page = Math.floor(offset / PAGE_SIZE);

    if (loaded[page] && offset + length <= (page + 1) * PAGE_SIZE) {
      return;
    }

    load(offset, offset + length);
  };

  const loadRange = (start?: number, end?: number) => {
    load(resolveIndex(start, 0, size), resolveIndex(end, size, size));
  };

  // Every read mmdb-lib makes goes through one of these.
  const wrappers: Record<string, (...args: any[]) => any> = {
    readUInt8: (offset = 0) => {
      loadAt(offset, 1);
      return buffer.readUInt8(offset);
    },
    readUInt16BE: (offset = 0) => {
      loadAt(offset, 2);
      return buffer.readUInt16BE(offset);
    },
    readUInt32BE: (offset = 0) => {
      loadAt(offset, 4);
      return buffer.readUInt32BE(offset);
    },
    readInt32BE: (offset = 0) => {
      loadAt(offset, 4);
      return buffer.readInt32BE(offset);
    },
    readFloatBE: (offset = 0) => {
      loadAt(offset, 4);
      return buffer.readFloatBE(offset);
    },
    readDoubleBE: (offset = 0) => {
      loadAt(offset, 8);
      return buffer.readDoubleBE(offset);
    },
    readUIntBE: (offset: number, byteLength: number) => {
      loadAt(offset, byteLength);
      return buffer.readUIntBE(offset, byteLength);
    },
    subarray: (start?: number, end?: number) => {
      loadRange(start, end);
      return buffer.subarray(start, end);
    },
    slice: (start?: number, end?: number) => {
      loadRange(start, end);
      return buffer.subarray(start, end);
    },
    toString: (encoding?: BufferEncoding, start?: number, end?: number) => {
      loadRange(start, end);
      return buffer.toString(encoding, start, end);
    },
  };

  const methods = new Map<PropertyKey, (...args: any[]) => any>();

  const getMethod = (prop: PropertyKey, method: (...args: any[]) => any) => {
    let wrapped = methods.get(prop);

    if (!wrapped) {
      wrapped =
        (typeof prop === 'string' && Object.hasOwn(wrappers, prop) && wrappers[prop]) ||
        // Anything else may read arbitrary bytes, so make sure the whole file is loaded.
        ((...args: any[]) => {
          load(0, size);
          return method.apply(buffer, args);
        });

      methods.set(prop, wrapped);
    }

    return wrapped;
  };

  const proxy = new Proxy(buffer, {
    get(target, prop) {
      if (typeof prop === 'string') {
        const code = prop.charCodeAt(0);

        // Index access, e.g. db[offset]
        if (code >= 48 && code <= 57) {
          const index = +prop;

          if (index < size) {
            const page = (index / PAGE_SIZE) | 0;

            if (!loaded[page]) {
              readPage(page);
            }

            return target[index];
          }
        }
      }

      const wrapped = methods.get(prop);

      if (wrapped) {
        return wrapped;
      }

      const value = Reflect.get(target, prop, target);

      return typeof value === 'function' ? getMethod(prop, value) : value;
    },
    set() {
      return false;
    },
  });

  return { buffer: proxy, close };
}
