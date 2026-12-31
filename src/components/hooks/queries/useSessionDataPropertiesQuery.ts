import { serializePropertyFilters } from '@/lib/params';
import type { PropertyFilter, ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useSessionDataPropertiesQuery(
  websiteId: string,
  params?: {
    propertyName?: string;
    propertyFilters?: PropertyFilter[];
  },
  options?: ReactQueryOptions,
) {
  const { propertyName, propertyFilters = [] } = params || {};
  return useAnalyticsQuery(
    'session-data/properties',
    { websiteId, propertyName, ...serializePropertyFilters(propertyFilters) },
    options,
  );
}
