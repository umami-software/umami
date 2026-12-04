import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { createTeamRequestSchema, listTeamsQuerySchema } from './request-schema';
import { createTeamResponseSchema, teamPageSchema } from './response-schema';

const listTeamsOperation = defineOperation({
  method: 'get',
  path: '/api/teams',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'getTeams',
    summary: 'List my teams',
    tags: ['Teams'],
    requestParams: { query: listTeamsQuerySchema },
    responses: {
      '200': jsonResponse(teamPageSchema, 'A page of teams.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

const createTeamOperation = defineOperation({
  method: 'post',
  path: '/api/teams',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'createTeam',
    summary: 'Create a team',
    tags: ['Teams'],
    requestBody: {
      required: true,
      content: { 'application/json': { schema: createTeamRequestSchema } },
    },
    responses: {
      '200': jsonResponse(createTeamResponseSchema, 'The team and its owner membership.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [listTeamsOperation, createTeamOperation] as const;
