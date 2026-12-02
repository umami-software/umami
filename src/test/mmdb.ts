import ipaddr from 'ipaddr.js';

/**
 * Minimal MaxMind DB (MMDB) writer for tests, so lookups can run against a real database
 * without committing a binary fixture. Writes an IPv6 tree (IPv4 networks live under ::/96)
 * with 24-bit records, per https://maxmind.github.io/MaxMind-DB/.
 */

type Value = string | number | boolean | Value[] | { [key: string]: Value } | Buffer;

const TYPES = {
  string: 2,
  double: 3,
  bytes: 4,
  uint16: 5,
  uint32: 6,
  map: 7,
  uint64: 9,
  array: 11,
  boolean: 14,
} as const;

function controlBytes(type: number, size: number) {
  let sizeBits: number;
  let extra: number[] = [];

  if (size < 29) {
    sizeBits = size;
  } else if (size < 285) {
    sizeBits = 29;
    extra = [size - 29];
  } else if (size < 65821) {
    sizeBits = 30;
    extra = [(size - 285) >> 8, (size - 285) & 0xff];
  } else {
    sizeBits = 31;
    const n = size - 65821;
    extra = [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
  }

  return type <= 7
    ? Buffer.from([(type << 5) | sizeBits, ...extra])
    : Buffer.from([sizeBits, type - 7, ...extra]);
}

function encodeUint(type: number, value: number | bigint) {
  const bytes: number[] = [];
  let n = BigInt(value);

  while (n > 0n) {
    bytes.unshift(Number(n & 0xffn));
    n >>= 8n;
  }

  return Buffer.concat([controlBytes(type, bytes.length), Buffer.from(bytes)]);
}

export function encodeValue(value: Value): Buffer {
  if (Buffer.isBuffer(value)) {
    return Buffer.concat([controlBytes(TYPES.bytes, value.length), value]);
  }

  if (typeof value === 'string') {
    const bytes = Buffer.from(value, 'utf8');
    return Buffer.concat([controlBytes(TYPES.string, bytes.length), bytes]);
  }

  if (typeof value === 'boolean') {
    return controlBytes(TYPES.boolean, value ? 1 : 0);
  }

  if (typeof value === 'number') {
    if (!Number.isInteger(value)) {
      const bytes = Buffer.alloc(8);
      bytes.writeDoubleBE(value);
      return Buffer.concat([controlBytes(TYPES.double, 8), bytes]);
    }

    return encodeUint(value <= 0xffff ? TYPES.uint16 : TYPES.uint32, value);
  }

  if (Array.isArray(value)) {
    return Buffer.concat([controlBytes(TYPES.array, value.length), ...value.map(encodeValue)]);
  }

  const entries = Object.entries(value);

  return Buffer.concat([
    controlBytes(TYPES.map, entries.length),
    ...entries.flatMap(([key, item]) => [encodeValue(key), encodeValue(item)]),
  ]);
}

interface Node {
  left?: Node | number;
  right?: Node | number;
}

function networkBits(cidr: string) {
  const [address, prefix] = ipaddr.parseCIDR(cidr);
  const bytes =
    address.kind() === 'ipv4'
      ? [...new Array(12).fill(0), ...address.toByteArray()]
      : address.toByteArray();
  const length = address.kind() === 'ipv4' ? prefix + 96 : prefix;

  return Array.from({ length }, (_, i) => (bytes[i >> 3] >> (7 - (i & 7))) & 1);
}

export interface MmdbNetwork {
  network: string;
  data: Value;
}

/**
 * Builds an MMDB file. `padding` adds unreferenced bytes to the end of the data section,
 * which makes the file span several pages for tests of lazy loading. `metadata` overrides
 * metadata fields, e.g. to produce an invalid database.
 */
export function writeMmdb(
  networks: MmdbNetwork[],
  {
    padding = 0,
    metadata: overrides = {},
  }: { padding?: number; metadata?: Record<string, Value> } = {},
) {
  const records: Buffer[] = [];
  const offsets: number[] = [];
  let dataSize = 0;

  for (const { data } of networks) {
    const encoded = encodeValue(data);
    offsets.push(dataSize);
    records.push(encoded);
    dataSize += encoded.length;
  }

  if (padding > 0) {
    records.push(encodeValue(Buffer.alloc(padding, 0xee)));
  }

  const root: Node = {};

  networks.forEach(({ network }, index) => {
    const bits = networkBits(network);
    let node = root;

    bits.forEach((bit, depth) => {
      const side = bit ? 'right' : 'left';

      if (depth === bits.length - 1) {
        node[side] = -(index + 1);
        return;
      }

      if (typeof node[side] !== 'object') {
        node[side] = {};
      }

      node = node[side] as Node;
    });
  });

  const nodes: Node[] = [];
  const ids = new Map<Node, number>();
  const queue = [root];

  while (queue.length) {
    const node = queue.shift() as Node;
    ids.set(node, nodes.length);
    nodes.push(node);

    for (const child of [node.left, node.right]) {
      if (typeof child === 'object') {
        queue.push(child);
      }
    }
  }

  const nodeCount = nodes.length;
  const tree = Buffer.alloc(nodeCount * 6);

  const recordValue = (record: Node | number | undefined) => {
    if (record === undefined) {
      return nodeCount;
    }

    if (typeof record === 'object') {
      return ids.get(record) as number;
    }

    return nodeCount + 16 + offsets[-record - 1];
  };

  nodes.forEach((node, i) => {
    tree.writeUIntBE(recordValue(node.left), i * 6, 3);
    tree.writeUIntBE(recordValue(node.right), i * 6 + 3, 3);
  });

  const metadata = Buffer.concat([
    Buffer.from([0xab, 0xcd, 0xef]),
    Buffer.from('MaxMind.com'),
    encodeValue({
      binary_format_major_version: 2,
      binary_format_minor_version: 0,
      build_epoch: 1700000000,
      database_type: 'Umami-Test',
      description: { en: 'Umami test database' },
      ip_version: 6,
      languages: ['en'],
      node_count: nodeCount,
      record_size: 24,
      ...overrides,
    }),
  ]);

  return Buffer.concat([tree, Buffer.alloc(16), ...records, metadata]);
}
