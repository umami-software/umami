import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, serverErrorResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/search-console/connection',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getWebsiteSearchConsoleConnection',
      summary: 'Get website Google Search Console connection',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }) },
      responses: {
        '200': {
          description: 'The connected Google account and selected property, if available.',
          content: {
            'application/json': {
              schema: z.object({
                connected: z.boolean(),
                googleEmail: z.string().nullable(),
                propertyUrl: z.string().nullable(),
              }),
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
      },
    },
  }),
] as const;
