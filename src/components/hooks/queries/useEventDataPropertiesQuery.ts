import type { ReactQueryOptions } from '@/lib/types';
import { useAnalyticsQuery } from './useAnalyticsQuery';

export function useEventDataPropertiesQuery(websiteId: string, options?: ReactQueryOptions) {
  return useAnalyticsQuery('event-data/properties', { websiteId }, options);
}
