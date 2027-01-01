import { describe, expect, test } from 'vitest';
import { createWebsiteRequestSchema, updateWebsiteRequestSchema } from './request-schema';

describe.each([
  ['create', createWebsiteRequestSchema],
  ['update', updateWebsiteRequestSchema],
])('%s website domain', (_, schema) => {
  test.each([
    ['bücher.example', 'xn--bcher-kva.example'],
    [' bücher.example ', 'xn--bcher-kva.example'],
    ['xn--bcher-kva.example', 'xn--bcher-kva.example'],
    ['example.com', 'example.com'],
  ])('stores %j as %s', (domain, expected) => {
    expect(schema.parse({ name: 'Site', domain }).domain).toBe(expected);
  });

  test.each([
    'https://bücher.example',
    'bücher.example/path',
    'bücher.example:8080',
    'bü cher.example',
    'Example.com',
  ])('rejects %j', domain => {
    expect(schema.safeParse({ name: 'Site', domain }).success).toBe(false);
  });
});
