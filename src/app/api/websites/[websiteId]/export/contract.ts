import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { websiteIdPathSchema } from '../../response-schema';
import { exportQuerySchema } from '../analytics-schema';

const exportWebsiteOperation = defineOperation({
  method: 'get',
  path: '/api/websites/{websiteId}/export',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'exportWebsite',
    summary: 'Export website analytics',
    tags: ['Websites'],
    requestParams: {
      path: websiteIdPathSchema,
      query: exportQuerySchema,
    },
    responses: {
      '200': jsonResponse(
        z.object({ zip: z.string().meta({ description: 'Base64-encoded ZIP archive.' }) }),
        'The exported ZIP archive.',
      ),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [exportWebsiteOperation] as const;
