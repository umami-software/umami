import { z } from 'zod';
import { funnelsOverviewQuerySchema } from '@/lib/analytics-schema';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  jsonResponse,
  notFoundResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';

const funnelStepSchema = z.object({
  type: z.string(),
  value: z.string(),
  filters: z
    .array(
      z.object({
        source: z.literal('field').optional(),
        property: z.string(),
        operator: z.string(),
        value: z.string(),
      }),
    )
    .optional(),
});

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/funnels/overview',
    audience: 'public',
    auth: 'bearer-or-share',
    operation: {
      operationId: 'getWebsiteFunnelsOverview',
      summary: 'Get website funnels with stats',
      tags: ['Websites'],
      requestParams: {
        path: z.object({ websiteId: z.uuid() }),
        query: funnelsOverviewQuerySchema,
      },
      responses: {
        '200': jsonResponse(
          z.object({
            data: z.array(
              z.object({
                id: z.string(),
                userId: z.string(),
                websiteId: z.string(),
                type: z.string(),
                name: z.string(),
                description: z.string(),
                parameters: z.object({
                  window: z.number(),
                  strict: z.boolean().optional(),
                  steps: z.array(funnelStepSchema),
                }),
                createdAt: z.iso.datetime(),
                updatedAt: z.iso.datetime(),
                stats: z
                  .array(
                    funnelStepSchema.extend({
                      visitors: z.number(),
                      previous: z.number(),
                      dropped: z.number(),
                      dropoff: z.number(),
                      remaining: z.number(),
                    }),
                  )
                  .nullable(),
                times: z
                  .object({
                    total: z.number().nullable(),
                    steps: z.array(z.number().nullable()),
                  })
                  .nullable(),
              }),
            ),
            count: z.number(),
            page: z.number(),
            pageSize: z.number(),
            orderBy: z.string().optional(),
            sortDescending: z.boolean().optional(),
            search: z.string().optional(),
          }),
          'The operation completed successfully.',
        ),
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '404': notFoundResponse,
      },
    },
  }),
] as const;
