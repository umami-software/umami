import { EVENT_COLUMNS } from './constants';
import type { QueryFilters } from './types';

const HOUR = 60 * 60 * 1000;

// A reset hour contains pre-reset events and is stamped before the clamped range.
// Read raw events for the first day, then resume the cheaper hourly scans.
export function isPartialResetHour(startDate: Date, resetAt: Date, now = Date.now()) {
  return +startDate === +resetAt && +resetAt % HOUR !== 0 && now - +resetAt < 24 * HOUR;
}

export interface RollupOptions {
  // Only reports that group by time need the requested bucket precision.
  bucketUnit?: string;
  pageviewMetric?: string;
  // The custom event rollup queries have no filter predicates or cohort join.
  rollup?: 'unfiltered';
}

export function getEventSource(
  filters: QueryFilters,
  options: RollupOptions = {},
  hasFilters = false,
) {
  // The rollup stores arrays of event fields, without event IDs or path/query pairs.
  if (
    filters.skipHourlyRollup ||
    filters.eventPropertyFilters?.length ||
    options.bucketUnit === 'minute' ||
    options.pageviewMetric === 'fullPath' ||
    (options.rollup === 'unfiltered' && hasFilters) ||
    Object.keys(filters).some(
      key => filters[key] != null && EVENT_COLUMNS.includes(key.replace(/\d+$/, '')),
    )
  ) {
    return 'website_event';
  }
  return 'website_event_stats_hourly';
}
