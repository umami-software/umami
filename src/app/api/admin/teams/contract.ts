import { listAdminTeamsQuerySchema } from '@/app/api/teams/request-schema';
import { teamPageSchema } from '@/app/api/teams/response-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';

const listAdminTeamsOperation = defineOperation({
  method: 'get',
  path: '/api/admin/teams',
  audience: 'internal',
  auth: 'bearer-or-share',
  operation: {
    operationId: 'getAdminTeams',
    summary: 'List all teams',
    tags: ['Administration'],
    requestParams: { query: listAdminTeamsQuerySchema },
    responses: {
      '200': jsonResponse(teamPageSchema, 'A page of teams with membership details and counts.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [listAdminTeamsOperation] as const;
