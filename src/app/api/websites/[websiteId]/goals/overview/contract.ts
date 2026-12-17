import { z } from 'zod';
import { goalsOverviewQuerySchema } from '@/lib/analytics-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, notFoundResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/goals/overview',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteGoalsOverview',
      summary: 'Get website goals with stats',
      tags: ['Websites'],
      requestParams: {
        path: z.object({ websiteId: z.uuid() }),
        query: goalsOverviewQuerySchema,
      },
      responses: {
        '200': {
          description: 'The operation completed successfully.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  data: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        userId: { type: 'string' },
                        websiteId: { type: 'string' },
                        type: { type: 'string' },
                        name: { type: 'string' },
                        description: { type: 'string' },
                        parameters: {
                          type: 'object',
                          properties: {
                            type: { type: 'string' },
                            value: { type: 'string' },
                          },
                        },
                        createdAt: { type: 'string', format: 'date-time' },
                        updatedAt: { type: 'string', format: 'date-time' },
                        stats: {
                          anyOf: [
                            {
                              type: 'object',
                              properties: {
                                num: { type: 'number' },
                                total: { type: 'number' },
                              },
                              required: ['num', 'total'],
                            },
                            { type: 'null' },
                          ],
                        },
                      },
                      required: [
                        'id',
                        'userId',
                        'websiteId',
                        'type',
                        'name',
                        'description',
                        'parameters',
                        'createdAt',
                        'updatedAt',
                        'stats',
                      ],
                    },
                  },
                  count: { type: 'number' },
                  page: { type: 'number' },
                  pageSize: { type: 'number' },
                  orderBy: { type: 'string' },
                  sortDescending: { type: 'boolean' },
                  search: { type: 'string' },
                },
                required: ['data', 'count', 'page', 'pageSize'],
              },
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '404': notFoundResponse,
      },
    },
  }),
] as const;
