import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  forbiddenResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { searchConsoleQuerySchema } from '../schema';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/search-console/query',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteSearchConsoleAnalytics',
      summary: 'Get Google Search Console analytics for a website',
      tags: ['Websites'],
      requestParams: {
        path: z.object({ websiteId: z.uuid() }),
        query: searchConsoleQuerySchema,
      },
      responses: {
        '200': {
          description: 'Search Analytics rows for the requested dimension and search type.',
          content: {
            'application/json': {
              schema: z.object({
                dimension: z.enum(['query', 'page', 'country', 'device', 'date']),
                type: z.enum([
                  'web',
                  'image',
                  'video',
                  'news',
                  'discover',
                  'googleNews',
                  'webMultimodal',
                ]),
                rows: z.array(
                  z.object({
                    key: z.string(),
                    clicks: z.number(),
                    impressions: z.number(),
                    ctr: z.number(),
                    position: z.number().nullable(),
                  }),
                ),
              }),
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '403': forbiddenResponse,
        '500': serverErrorResponse,
      },
    },
  }),
] as const;
