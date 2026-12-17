import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  jsonResponse,
  notFoundResponse,
  okSchema,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { agentRange, agentReport, requestRow } from './schema';

const path = '/api/websites/{websiteId}/ai-requests';
const pathParams = z.object({ websiteId: z.uuid() });
export const operations = [
  defineOperation({
    method: 'get',
    path,
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getWebsiteAiRequests',
      summary: 'Get automated document requests grouped by provider and verification',
      tags: ['Websites'],
      requestParams: { path: pathParams, query: agentRange },
      responses: {
        200: jsonResponse(
          z.object({ enabled: z.boolean(), rows: z.array(requestRow), truncated: z.boolean() }),
        ),
        400: badRequestResponse,
        401: unauthorizedResponse,
      },
    },
  }),
  defineOperation({
    method: 'post',
    path,
    audience: 'collect',
    auth: 'bearer',
    operation: {
      operationId: 'sendAiRequest',
      summary: 'Report an automated document request from a trusted server',
      description:
        'Requires the website-specific AI_AGENT_KEYS bearer secret. Only pass verifiedSigner after an edge service has verified the request signature.',
      tags: ['Collection'],
      requestParams: { path: pathParams },
      requestBody: { required: true, content: { 'application/json': { schema: agentReport } } },
      responses: {
        200: jsonResponse(okSchema),
        400: badRequestResponse,
        401: unauthorizedResponse,
        404: notFoundResponse,
      },
    },
  }),
];
