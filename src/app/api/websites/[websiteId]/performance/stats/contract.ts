import { z } from 'zod';
import { performanceStatsQuerySchema } from '@/lib/analytics-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, notFoundResponse, unauthorizedResponse } from '@/openapi/schemas';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/performance/stats',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsitePerformanceStats',
      summary: 'Get website performance stats',
      tags: ['Websites'],
      requestParams: {
        path: z.object({ websiteId: z.uuid() }),
        query: performanceStatsQuerySchema,
      },
      responses: {
        '200': {
          description: 'Analytics results.',
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  lcp: {
                    type: 'object',
                    properties: {
                      p50: {
                        type: 'number',
                      },
                      p75: {
                        type: 'number',
                      },
                      p95: {
                        type: 'number',
                      },
                      count: {
                        type: 'number',
                      },
                    },
                    required: ['p50', 'p75', 'p95', 'count'],
                  },
                  inp: {
                    type: 'object',
                    properties: {
                      p50: {
                        type: 'number',
                      },
                      p75: {
                        type: 'number',
                      },
                      p95: {
                        type: 'number',
                      },
                      count: {
                        type: 'number',
                      },
                    },
                    required: ['p50', 'p75', 'p95', 'count'],
                  },
                  cls: {
                    type: 'object',
                    properties: {
                      p50: {
                        type: 'number',
                      },
                      p75: {
                        type: 'number',
                      },
                      p95: {
                        type: 'number',
                      },
                      count: {
                        type: 'number',
                      },
                    },
                    required: ['p50', 'p75', 'p95', 'count'],
                  },
                  fcp: {
                    type: 'object',
                    properties: {
                      p50: {
                        type: 'number',
                      },
                      p75: {
                        type: 'number',
                      },
                      p95: {
                        type: 'number',
                      },
                      count: {
                        type: 'number',
                      },
                    },
                    required: ['p50', 'p75', 'p95', 'count'],
                  },
                  ttfb: {
                    type: 'object',
                    properties: {
                      p50: {
                        type: 'number',
                      },
                      p75: {
                        type: 'number',
                      },
                      p95: {
                        type: 'number',
                      },
                      count: {
                        type: 'number',
                      },
                    },
                    required: ['p50', 'p75', 'p95', 'count'],
                  },
                  count: {
                    type: 'number',
                  },
                },
                required: ['lcp', 'inp', 'cls', 'fcp', 'ttfb', 'count'],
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
