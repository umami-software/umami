import { listTeamsQuerySchema, teamUserIdPathSchema } from '@/app/api/teams/request-schema';
import { teamPageSchema } from '@/app/api/teams/response-schema';
import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';

const listUserTeamsOperation = defineOperation({
  method: 'get',
  path: '/api/users/{userId}/teams',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'getUserTeams',
    summary: "List a user's teams",
    tags: ['Users'],
    requestParams: { path: teamUserIdPathSchema, query: listTeamsQuerySchema },
    responses: {
      '200': jsonResponse(teamPageSchema, 'A page of teams the specified user belongs to.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [listUserTeamsOperation] as const;
