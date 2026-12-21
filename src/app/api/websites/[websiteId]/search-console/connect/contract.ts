import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  serverErrorResponse,
  serviceUnavailableResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'post',
    path: '/api/websites/{websiteId}/search-console/connect',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'connectWebsiteGoogleSearchConsole',
      summary: 'Start Google Search Console authorization for a website',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }) },
      responses: {
        '200': {
          description: 'The Google authorization URL.',
          content: {
            'application/json': {
              schema: z.object({ authorizationUrl: z.url() }),
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
        '503': serviceUnavailableResponse,
      },
    },
  }),
] as const;
