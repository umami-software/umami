import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { serverErrorResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'delete',
    path: '/api/websites/{websiteId}/search-console/disconnect',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'disconnectWebsiteGoogleSearchConsole',
      summary: 'Disconnect a Google Search Console account from a website owner',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }) },
      responses: {
        '200': {
          description: 'Whether a Google Search Console account was disconnected.',
          content: {
            'application/json': {
              schema: z.object({ success: z.boolean(), disconnected: z.boolean() }),
            },
          },
        },
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
      },
    },
  }),
] as const;
