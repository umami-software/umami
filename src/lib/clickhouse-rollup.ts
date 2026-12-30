import { EVENT_COLUMNS } from './constants';
import type { QueryFilters } from './types';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const MAX_SAMPLED_YEARS = 50;

const FIXED_OFFSET_RE = /^([+-])(\d{2})(?::?(\d{2}))?$/;
const ianaFormatters = new Map<string, Intl.DateTimeFormat>();

function isValidDate(date?: Date): date is Date {
  return date instanceof Date && Number.isFinite(+date);
}

function parseFixedOffsetMs(timezone: string): number | undefined {
  const match = FIXED_OFFSET_RE.exec(timezone);
  if (!match) {
    return undefined;
  }

  const hours = Number(match[2]);
  const minutes = match[3] ? Number(match[3]) : 0;
  if (hours > 23 || minutes > 59) {
    return undefined;
  }

  const offset = hours * HOUR + minutes * MINUTE;
  return match[1] === '-' ? -offset : offset;
}

function getIanaFormatter(timezone: string): Intl.DateTimeFormat | undefined {
  const key = timezone.toLowerCase();
  const cached = ianaFormatters.get(key);
  if (cached) {
    return cached;
  }

  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    ianaFormatters.set(key, formatter);
    return formatter;
  } catch {
    return undefined;
  }
}

// Computes the exact UTC offset at a true UTC instant without depending on host TZ.
// (date-fns-tz's getTimezoneOffset treats the supplied Date as local wall time.)
function getUtcOffsetMs(formatter: Intl.DateTimeFormat, instant: Date): number {
  let year = 0;
  let month = 0;
  let day = 0;
  let hour = 0;
  let minute = 0;
  let second = 0;

  for (const part of formatter.formatToParts(instant)) {
    switch (part.type) {
      case 'year':
        year = Number(part.value);
        break;
      case 'month':
        month = Number(part.value);
        break;
      case 'day':
        day = Number(part.value);
        break;
      case 'hour':
        hour = Number(part.value);
        break;
      case 'minute':
        minute = Number(part.value);
        break;
      case 'second':
        second = Number(part.value);
        break;
    }
  }

  const localAsUtc = Date.UTC(year, month - 1, day, hour % 24, minute, second);
  const instantSec = Math.floor(instant.getTime() / SECOND) * SECOND;
  return localAsUtc - instantSec;
}

function getSampleYears(startYear: number, endYear: number): number[] {
  const span = endYear - startYear + 1;
  if (span <= MAX_SAMPLED_YEARS) {
    return Array.from({ length: span }, (_, index) => startYear + index);
  }

  const years = new Set<number>([startYear, startYear + 1, endYear - 1, endYear]);
  const step = (endYear - startYear) / (MAX_SAMPLED_YEARS - 1);
  for (let index = 1; index < MAX_SAMPLED_YEARS - 1; index++) {
    years.add(Math.round(startYear + index * step));
  }
  return [...years];
}

// Probe start, end, midpoint, and Jan 1 / Jul 1 across intervening years (capped at
// MAX_SAMPLED_YEARS) so seasonal 30-minute DST shifts (e.g. Australia/Lord_Howe) and
// historical multi-year offset changes (e.g. Asia/Pyongyang 2015-2018) are caught in bounded time.
function getOffsetSampleDates(startDate?: Date, endDate?: Date): Date[] {
  const start = isValidDate(startDate) ? startDate : undefined;
  const end = isValidDate(endDate) ? endDate : undefined;

  if (start && end && +start <= +end) {
    const samples = [start, end];
    const midpoint = Math.floor((+start + +end) / 2);
    if (midpoint > +start && midpoint < +end) {
      samples.push(new Date(midpoint));
    }

    const startYear = start.getUTCFullYear();
    const endYear = end.getUTCFullYear();

    for (const year of getSampleYears(startYear, endYear)) {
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
  const upper = normalized.toUpperCase();
  if (!normalized || upper === 'UTC' || upper === 'ETC/UTC' || upper === 'Z') {
    return false;
  }

  const fixedOffset = parseFixedOffsetMs(normalized);
  if (fixedOffset !== undefined) {
    return fixedOffset % HOUR !== 0;
  }

  const formatter = getIanaFormatter(normalized);
  if (!formatter) {
    return false;
  }

  for (const sample of getOffsetSampleDates(startDate, endDate)) {
    if (getUtcOffsetMs(formatter, sample) % HOUR !== 0) {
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
    Object.keys(filters).some(
      key => filters[key] != null && EVENT_COLUMNS.includes(key.replace(/\d+$/, '')),
    )
  ) {
    return 'website_event';
  }
  return 'website_event_stats_hourly';
}
