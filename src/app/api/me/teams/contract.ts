import { listTeamsQuerySchema } from '@/app/api/teams/request-schema';
import { teamPageSchema } from '@/app/api/teams/response-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';

const listMyTeamsOperation = defineOperation({
  method: 'get',
  path: '/api/me/teams',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'getMyTeams',
    summary: 'List my team memberships',
    tags: ['Account'],
    requestParams: { query: listTeamsQuerySchema },
    responses: {
      '200': jsonResponse(teamPageSchema, 'A page of teams the current user belongs to.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [listMyTeamsOperation] as const;
