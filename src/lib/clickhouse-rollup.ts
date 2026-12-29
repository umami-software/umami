import { getTimezoneOffset } from 'date-fns-tz';
import { EVENT_COLUMNS } from './constants';
import type { QueryFilters } from './types';

const SECOND = 1000;
const QUARTER_HOUR = 15 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

function isValidDate(date?: Date): date is Date {
  return date instanceof Date && Number.isFinite(+date);
}

// A timezone with a 30-minute DST shift (e.g. Australia/Lord_Howe: +11:00 summer, +10:30 winter)
// can start and end a long range on a whole-hour offset while crossing a sub-hour offset in between.
// Probing start, end, and Jan 1 / Jul 1 across at most three years covers every range in O(1).
function getOffsetSampleDates(startDate?: Date, endDate?: Date): Date[] {
  const start = isValidDate(startDate) ? startDate : undefined;
  const end = isValidDate(endDate) ? endDate : undefined;

  if (start && end && +start <= +end) {
    const samples = [start, end];
    const startYear = start.getUTCFullYear();
    const endYear = end.getUTCFullYear();

    for (const year of new Set([startYear, Math.min(startYear + 1, endYear), endYear])) {
      for (const month of [0, 6]) {
        const probe = new Date(Date.UTC(year, month, 1));
        if (+probe > +start && +probe < +end) {
          samples.push(probe);
        }
      }
    }

    return samples;
  }

  const refYear = (start ?? end ?? new Date()).getUTCFullYear();
  const samples = [new Date(Date.UTC(refYear, 0, 1)), new Date(Date.UTC(refYear, 6, 1))];
  if (end) samples.unshift(end);
  if (start) samples.unshift(start);
  return samples;
}

export function hasSubHourUtcOffset(timezone?: string, startDate?: Date, endDate?: Date): boolean {
  if (!timezone) {
    return false;
  }

  const normalized = timezone.trim();
  if (!normalized || normalized.toUpperCase() === 'UTC' || normalized === 'Etc/UTC') {
    return false;
  }

  for (const sample of getOffsetSampleDates(startDate, endDate)) {
    const offset = getTimezoneOffset(normalized, sample);
    if (Number.isFinite(offset) && offset % HOUR !== 0) {
      return true;
    }
  }

  return false;
}

function isSubHourQuarterMark(ms: number): boolean {
  const mod = ((ms % HOUR) + HOUR) % HOUR;
  return mod !== 0 && mod % QUARTER_HOUR === 0;
}

// Aggregate endpoints like /stats and /metrics omit timezone and pass only startAt/endAt.
// Sub-hour timezone calendar ranges land on :15/:30/:45 boundaries (or .999/second-before ends),
// which cannot align with whole-UTC-hour rollup rows without dropping or leaking events.
// Limiting this check to quarter-hour marks preserves rollup scans for post-reset and rolling ranges.
export function hasSubHourRangeBoundary(startDate?: Date, endDate?: Date): boolean {
  if (isValidDate(startDate) && isSubHourQuarterMark(+startDate)) {
    return true;
  }

  if (isValidDate(endDate)) {
    const end = +endDate;
    if (
      isSubHourQuarterMark(end) ||
      isSubHourQuarterMark(end + 1) ||
      isSubHourQuarterMark(end + SECOND)
    ) {
      return true;
    }
  }

  return false;
}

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
  // The rollup groups events into whole UTC hours and stores arrays of event fields,
  // without event IDs, path/query pairs, or sub-hour timestamp precision.
  if (
    filters.skipHourlyRollup ||
    filters.eventPropertyFilters?.length ||
    options.bucketUnit === 'minute' ||
    options.pageviewMetric === 'fullPath' ||
    (options.rollup === 'unfiltered' && hasFilters) ||
    hasSubHourUtcOffset(filters.timezone, filters.startDate, filters.endDate) ||
    hasSubHourRangeBoundary(filters.startDate, filters.endDate) ||
    Object.keys(filters).some(
      key => filters[key] != null && EVENT_COLUMNS.includes(key.replace(/\d+$/, '')),
    )
  ) {
    return 'website_event';
  }
  return 'website_event_stats_hourly';
}
