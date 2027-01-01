import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { userConfigSchema, userConfigUpdateSchema } from './schema';

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/me/config',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getMyConfig',
      summary: 'Get my settings',
      tags: ['Account'],
      responses: {
        '200': jsonResponse(userConfigSchema, "The current user's saved settings."),
        '401': unauthorizedResponse,
      },
    },
  }),
  defineOperation({
    method: 'post',
    path: '/api/me/config',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'updateMyConfig',
      summary: 'Update my settings',
      tags: ['Account'],
      requestBody: {
        required: true,
        content: {
          'application/json': {
            schema: userConfigUpdateSchema,
          },
        },
      },
      responses: {
        '200': jsonResponse(userConfigSchema, "The current user's saved settings."),
        '400': badRequestResponse,
        '401': unauthorizedResponse,
      },
    },
  }),
] as const;
