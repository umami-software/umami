import { describe, expect, it } from 'vitest';
import { DOMAIN_REGEX } from '@/lib/constants';
import { createWebsiteRequestSchema, updateWebsiteRequestSchema } from './request-schema';

describe('website domain validation', () => {
  it.each(['intranet', 'metrics-2', 'a'.repeat(63), 'example.com', 'localhost:8080'])(
    'accepts %s on the website forms and API',
    domain => {
      expect(DOMAIN_REGEX.test(domain)).toBe(true);
      expect(createWebsiteRequestSchema.safeParse({ name: 'Website', domain }).success).toBe(true);
      expect(updateWebsiteRequestSchema.safeParse({ domain }).success).toBe(true);
    },
  );

  it.each(['-intranet', 'intranet-', 'a'.repeat(64), 'intranet:8080', 'https://intranet', '123'])(
    'rejects %s on the website forms and API',
    domain => {
      expect(DOMAIN_REGEX.test(domain)).toBe(false);
      expect(createWebsiteRequestSchema.safeParse({ name: 'Website', domain }).success).toBe(false);
      expect(updateWebsiteRequestSchema.safeParse({ domain }).success).toBe(false);
    },
  );
});
