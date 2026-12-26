import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { websiteIdPathSchema } from '../../../response-schema';
import { analyticsQuerySchema, websiteStatsSeriesSchema } from '../../analytics-schema';

const getWebsiteStatsSeriesOperation = defineOperation({
  method: 'get',
  path: '/api/websites/{websiteId}/stats/series',
  audience: 'internal',
  auth: 'bearer-or-share',
  operation: {
    operationId: 'getWebsiteStatsSeries',
    summary: 'Get website summary stats as a time series',
    description:
      'Returns pageviews, unique visitors, visits, bounces and total time on site bucketed by `unit` in the given `timezone`. When `compare` is set the comparison period is included.',
    tags: ['Websites'],
    requestParams: {
      path: websiteIdPathSchema,
      query: analyticsQuerySchema,
    },
    responses: {
      '200': jsonResponse(websiteStatsSeriesSchema, 'Time series.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getWebsiteStatsSeriesOperation] as const;
