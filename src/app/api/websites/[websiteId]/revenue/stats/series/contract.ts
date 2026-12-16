import { defineOperation } from '@/openapi/operation';
import { badRequestResponse, jsonResponse, unauthorizedResponse } from '@/openapi/schemas';
import { websiteIdPathSchema } from '../../../../response-schema';
import { revenueQuerySchema, revenueStatsSeriesSchema } from '../../../analytics-schema';

const getWebsiteRevenueStatsSeriesOperation = defineOperation({
  method: 'get',
  path: '/api/websites/{websiteId}/revenue/stats/series',
  audience: 'internal',
  auth: 'bearer-or-share',
  operation: {
    operationId: 'getWebsiteRevenueStatsSeries',
    summary: 'Get website revenue totals as a time series',
    description:
      'Returns the revenue totals bucketed by `unit` in the given `timezone`, for buckets with revenue. Customers and sessions active in several buckets count in each, so only `sum` and `count` add up to the totals for the range.',
    tags: ['Websites'],
    requestParams: {
      path: websiteIdPathSchema,
      query: revenueQuerySchema,
    },
    responses: {
      '200': jsonResponse(revenueStatsSeriesSchema, 'Time series.'),
      '400': badRequestResponse,
      '401': unauthorizedResponse,
    },
  },
});

export const operations = [getWebsiteRevenueStatsSeriesOperation] as const;
