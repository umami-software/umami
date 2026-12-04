import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  jsonResponse,
  notFoundResponse,
  okSchema,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { teamIdPathSchema, updateTeamRequestSchema } from '../request-schema';
import { teamDetailsSchema, teamSchema } from '../response-schema';

const getTeamOperation = defineOperation({
  method: 'get',
  path: '/api/teams/{teamId}',
  audience: 'public',
  auth: 'bearer-or-share',
  operation: {
    operationId: 'getTeam',
    summary: 'Get a team',
    tags: ['Teams'],
    requestParams: { path: teamIdPathSchema },
    responses: {
      '200': jsonResponse(teamDetailsSchema, 'Team details, including members.'),
      '401': unauthorizedResponse,
      '404': notFoundResponse,
    },
  },
});

const updateTeamOperation = defineOperation({
  method: 'post',
  path: '/api/teams/{teamId}',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'updateTeam',
    summary: 'Update a team',
    tags: ['Teams'],
    requestParams: { path: teamIdPathSchema },
    requestBody: {
      required: true,
      content: { 'application/json': { schema: updateTeamRequestSchema } },
    },
    responses: {
      '200': jsonResponse(teamSchema, 'Team updated.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

const deleteTeamOperation = defineOperation({
  method: 'delete',
  path: '/api/teams/{teamId}',
  audience: 'public',
  auth: 'bearer',
  operation: {
    operationId: 'deleteTeam',
    summary: 'Delete a team',
    tags: ['Teams'],
    requestParams: { path: teamIdPathSchema },
    responses: {
      '200': jsonResponse(okSchema, 'Team deleted.'),
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getTeamOperation, updateTeamOperation, deleteTeamOperation] as const;
