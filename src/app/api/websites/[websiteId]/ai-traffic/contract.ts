import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { aiTrafficReport, aiTrafficSchema } from './schema';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/ai-traffic',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getWebsiteAiTraffic',
      summary: 'Get AI traffic, engagement and referral breakdowns',
      tags: ['Websites'],
      requestParams: { path: z.object({ websiteId: z.uuid() }), query: aiTrafficSchema },
      responses: {
        200: jsonResponse(aiTrafficReport),
        400: badRequestResponse,
        401: unauthorizedResponse,
      },
    },
  }),
];
