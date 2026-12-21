import { z } from 'zod';
import { defineOperation } from '@/openapi/operation';
import {
  badRequestResponse,
  serverErrorResponse,
  unauthorizedResponse,
} from '@/openapi/schemas';
import { searchConsolePropertySelectionSchema } from '../schema';

const websitePath = z.object({ websiteId: z.uuid() });

export const operations = [
  defineOperation({
    method: 'get',
    path: '/api/websites/{websiteId}/search-console/properties',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'getWebsiteSearchConsoleProperties',
      summary: 'List Google Search Console properties available to a website',
      tags: ['Websites'],
      requestParams: { path: websitePath },
      responses: {
        '200': {
          description: 'Available properties and the currently selected property.',
          content: {
            'application/json': {
              schema: z.object({
                googleEmail: z.string(),
                properties: z.array(
                  z.object({
                    siteUrl: z.string(),
                    permissionLevel: z.string(),
                  }),
                ),
                selectedProperty: z.string().nullable(),
              }),
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
      },
    },
  }),
  defineOperation({
    method: 'post',
    path: '/api/websites/{websiteId}/search-console/properties',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'selectWebsiteSearchConsoleProperty',
      summary: 'Select a Google Search Console property for a website',
      tags: ['Websites'],
      requestParams: { path: websitePath },
      requestBody: {
        required: true,
        content: { 'application/json': { schema: searchConsolePropertySelectionSchema } },
      },
      responses: {
        '200': {
          description: 'The selected property.',
          content: {
            'application/json': {
              schema: z.object({
                propertyUrl: z.string(),
                permissionLevel: z.string(),
              }),
            },
          },
        },
        '400': badRequestResponse,
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
      },
    },
  }),
  defineOperation({
    method: 'delete',
    path: '/api/websites/{websiteId}/search-console/properties',
    audience: 'public',
    auth: 'bearer',
    operation: {
      operationId: 'removeWebsiteSearchConsoleProperty',
      summary: 'Remove the selected Google Search Console property from a website',
      tags: ['Websites'],
      requestParams: { path: websitePath },
      responses: {
        '200': {
          description: 'Whether a property mapping was removed.',
          content: {
            'application/json': {
              schema: z.object({ success: z.boolean(), removed: z.boolean() }),
            },
          },
        },
        '401': unauthorizedResponse,
        '500': serverErrorResponse,
      },
    },
  }),
] as const;
