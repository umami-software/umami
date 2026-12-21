import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/integrations/google-search-console/callback',
    audience: 'internal',
    auth: 'none',
    operation: {
      operationId: 'completeGoogleSearchConsoleAuthorization',
      summary: 'Complete Google Search Console OAuth authorization',
      tags: ['Integrations'],
      requestParams: {
        query: z.object({
          state: z.string().optional(),
          code: z.string().optional(),
          error: z.string().optional(),
          scope: z.string().optional(),
        }),
      },
      responses: {
        '303': {
          description: 'Redirects the user to the website settings page.',
          headers: {
            Location: {
              description: 'Website settings URL with the authorization result.',
              schema: { type: 'string', format: 'uri' },
            },
          },
        },
        '400': {
          description: 'OAuth state validation failed or the authorization request expired.',
          content: {
            'application/json': {
              schema: z.object({
                error: z.object({ code: z.string(), message: z.string() }),
              }),
            },
          },
        },
      },
    },
  }),
] as const;
