import {
  addDays,
  addHours,
  addMinutes,
  addMonths,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarWeeks,
  differenceInCalendarYears,
  differenceInDays,
  differenceInHours,
  differenceInMinutes,
  endOfDay,
  endOfHour,
  endOfMinute,
  endOfMonth,
  endOfWeek,
  endOfYear,
  format,
  isBefore,
  isDate,
  isEqual,
  isSameDay,
  isValid,
  max,
  min,
  startOfDay,
  startOfHour,
  startOfMinute,
  startOfMonth,
  startOfWeek,
  startOfYear,
  subDays,
  subHours,
  subMinutes,
  subMonths,
  subWeeks,
  subYears,
} from 'date-fns';
import { fromZonedTime, toZonedTime } from 'date-fns-tz';
import { TIMEZONE_LEGACY } from '@/lib/constants';
import { getDateLocale } from '@/lib/lang';
import type { DateRange } from '@/lib/types';

export const TIME_UNIT = {
  minute: 'minute',
  hour: 'hour',
  day: 'day',
  week: 'week',
  month: 'month',
  year: 'year',
};

export const DATE_PERIODS = [
  'today',
  '24h',
  '7d',
  '30d',
  '0day',
  '24hour',
  '0week',
  '7day',
  '0month',
  '30day',
  '90day',
  '0year',
  '6month',
  '12month',
] as const;

export type DatePeriod = (typeof DATE_PERIODS)[number];

export const DATE_FUNCTIONS = {
  minute: {
    diff: differenceInMinutes,
    add: addMinutes,
    sub: subMinutes,
    start: startOfMinute,
    end: endOfMinute,
  },
  hour: {
    diff: differenceInHours,
    add: addHours,
    sub: subHours,
    start: startOfHour,
    end: endOfHour,
  },
  day: {
    diff: differenceInCalendarDays,
    add: addDays,
    sub: subDays,
    start: startOfDay,
    end: endOfDay,
  },
  week: {
    diff: differenceInCalendarWeeks,
    add: addWeeks,
    sub: subWeeks,
    start: startOfWeek,
    end: endOfWeek,
  },
  month: {
    diff: differenceInCalendarMonths,
    add: addMonths,
    sub: subMonths,
    start: startOfMonth,
    end: endOfMonth,
  },
  year: {
    diff: differenceInCalendarYears,
    add: addYears,
    sub: subYears,
    start: startOfYear,
    end: endOfYear,
  },
};

export const DATE_FORMATS = {
  minute: 'yyyy-MM-dd HH:mm',
  hour: 'yyyy-MM-dd HH',
  day: 'yyyy-MM-dd',
  week: "yyyy-'W'II",
  month: 'yyyy-MM',
  year: 'yyyy',
};

export function normalizeTimezone(timezone: string): string {
  return TIMEZONE_LEGACY[timezone] || timezone;
}

export function getMaxSelectableDate(now = new Date()) {
  return max([endOfYear(now), addMonths(now, 6)]);
}

export function isValidTimezone(timezone: string) {
  try {
    const normalizedTimezone = normalizeTimezone(timezone);
    Intl.DateTimeFormat(undefined, { timeZone: normalizedTimezone });
    return true;
  } catch {
    return false;
  }
}

export function getTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function parseDateValue(value: string) {
  const match = value.match?.(/^(?<num>\d+)(?<unit>hour|day|week|month|year)$/);

  if (!match) return null;

  const { num, unit } = match.groups;

  return { num: +num, unit };
}

export function getPeriodDateRange(period: DatePeriod, timezone = 'UTC', now = new Date()) {
  switch (period) {
    case '24h':
      return { startDate: subHours(now, 24), endDate: now };
    case '7d':
      return { startDate: subDays(now, 7), endDate: now };
    case '30d':
      return { startDate: subDays(now, 30), endDate: now };
    case 'today': {
      const zonedNow = toZonedTime(now, timezone);

      return {
        startDate: fromZonedTime(startOfDay(zonedNow), timezone),
        endDate: fromZonedTime(endOfDay(zonedNow), timezone),
      };
    }
    default: {
      const dateRange = parseDateRange(period, undefined, 'en-US', timezone, now);

      return {
        startDate: fromZonedTime(dateRange.startDate, timezone),
        endDate: fromZonedTime(dateRange.endDate, timezone),
      };
    }
  }
}

export function parseDateRange(
  value: string,
  unitValue?: string,
  locale = 'en-US',
  timezone?: string,
  nowValue = new Date(),
): DateRange {
  if (typeof value !== 'string') {
    return null;
  }

  if (value.startsWith('range')) {
    const [, startTime, endTime, rangeType] = value.split(':');

    const startTimestamp = Number(startTime);
    const endTimestamp = Number(endTime);

    if (!startTime || !endTime || Number.isNaN(startTimestamp) || Number.isNaN(endTimestamp)) {
      return null;
    }

    const startDate = new Date(startTimestamp);
    let endDate = new Date(endTimestamp);

    if (!isValid(startDate) || !isValid(endDate) || startDate > endDate) {
      return null;
    }

    // "All time" keeps going: the stored end is only the latest event when the option was selected.
    // The end of the hour, as in the hour ranges, keeps the range stable between renders.
    if (rangeType === 'all') {
      const now = timezone ? toZonedTime(nowValue, timezone) : nowValue;

      endDate = max([endDate, endOfHour(now)]);
    }

    const unit = getMinimumUnit(startDate, endDate, true);

    return {
      startDate,
      endDate,
      value,
      ...parseDateValue(value),
      unit,
    };
  }

  const date = nowValue;
  const now = timezone ? toZonedTime(date, timezone) : date;
  const dateLocale = getDateLocale(locale);
  const dateValue = parseDateValue(value);

  if (!dateValue) {
    return null;
  }

  const { num = 1, unit } = dateValue;

  let result: DateRange;

  switch (unit) {
    case 'hour':
      result = {
        startDate: num ? subHours(startOfHour(now), num) : startOfHour(now),
        endDate: endOfHour(now),
        offset: 0,
        num: num || 1,
        unit: unitValue || unit,
        value,
      };
      break;
    case 'day':
      result = {
        startDate: num ? subDays(startOfDay(now), num) : startOfDay(now),
        endDate: endOfDay(now),
        unit: unitValue ? unitValue : num ? 'day' : 'hour',
        offset: 0,
        num: num || 1,
        value,
      };
      break;
    case 'week':
      result = {
        startDate: num
          ? subWeeks(startOfWeek(now, { locale: dateLocale }), num)
          : startOfWeek(now, { locale: dateLocale }),
        endDate: endOfWeek(now, { locale: dateLocale }),
        unit: unitValue || 'day',
        offset: 0,
        num: num || 1,
        value,
      };
      break;
    case 'month':
      result = {
        startDate: num ? subMonths(startOfMonth(now), num) : startOfMonth(now),
        endDate: endOfMonth(now),
        unit: unitValue ? unitValue : num ? 'month' : 'day',
        offset: 0,
        num: num || 1,
        value,
      };
      break;
    case 'year':
      result = {
        startDate: num ? subYears(startOfYear(now), num) : startOfYear(now),
        endDate: endOfYear(now),
        unit: unitValue || 'month',
        offset: 0,
        num: num || 1,
        value,
      };
      break;
  }

  // A corrupted value can overflow to an Invalid Date (e.g. 999999999day), which must
  // fall back like other invalid ranges instead of propagating to callers.
  if (!isValid(result.startDate) || !isValid(result.endDate) || result.startDate > result.endDate) {
    return null;
  }

  return result;
}

export function getOffsetDateRange(dateRange: DateRange, offset: number) {
  if (offset === 0) {
    return dateRange;
  }

  const { startDate, endDate, unit, num, value } = dateRange;

  const change = num * offset;
  const { add } = DATE_FUNCTIONS[unit];
  const { unit: originalUnit } = parseDateValue(value) || {};

  switch (originalUnit) {
    case 'day':
      return {
        ...dateRange,
        offset,
        startDate: addDays(startDate, change),
        endDate: addDays(endDate, change),
      };
    case 'week':
      return {
        ...dateRange,
        offset,
        startDate: addWeeks(startDate, change),
        endDate: addWeeks(endDate, change),
      };
    case 'month':
      return {
        ...dateRange,
        offset,
        startDate: addMonths(startDate, change),
        // endDate is the end of a month, and addMonths keeps its day number
        // (Sep 30 - 1 month = Aug 30), so re-anchor it to the end of the target month.
        endDate: endOfMonth(addMonths(endDate, change)),
      };
    case 'year':
      return {
        ...dateRange,
        offset,
        startDate: addYears(startDate, change),
        endDate: addYears(endDate, change),
      };
    default:
      return {
        startDate: add(startDate, change),
        endDate: add(endDate, change),
        offset,
        value,
        unit,
        num,
      };
  }
}

export function getAllowedUnits(startDate: Date, endDate: Date) {
  const units = ['minute', 'hour', 'day', 'month', 'year'];
  const minUnit = getMinimumUnit(startDate, endDate);
  const index = units.indexOf(minUnit === 'year' ? 'month' : minUnit);

  return index >= 0 ? units.splice(index) : [];
}

export function getMinimumUnit(
  startDate: number | Date,
  endDate: number | Date,
  isDateRange: boolean = false,
) {
  if (differenceInMinutes(endDate, startDate) <= 60) {
    return 'minute';
  } else if (
    isDateRange
      ? differenceInHours(endDate, startDate) <= 48
      : differenceInDays(endDate, startDate) <= 30
  ) {
    return 'hour';
  } else if (differenceInCalendarMonths(endDate, startDate) <= 7) {
    return 'day';
  } else if (differenceInCalendarMonths(endDate, startDate) <= 24) {
    return 'month';
  }

  return 'year';
}

export function maxDate(...args: Date[]) {
  return max(args.filter(n => isDate(n)));
}

export function minDate(...args: any[]) {
  return min(args.filter(n => isDate(n)));
}

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/**
 * A date's wall-clock time in `timezone` (the runtime's zone when omitted), as milliseconds on a
 * timeline with no daylight saving changes, where every day is exactly 24 hours long.
 */
function toWallTime(date: Date, timezone?: string) {
  const d = timezone ? toZonedTime(date, timezone) : date;

  return Date.UTC(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    d.getHours(),
    d.getMinutes(),
    d.getSeconds(),
    d.getMilliseconds(),
  );
}

/** The inverse of `toWallTime`. */
function fromWallTime(wallTime: number, timezone?: string) {
  const w = new Date(wallTime);
  const local = new Date(
    w.getUTCFullYear(),
    w.getUTCMonth(),
    w.getUTCDate(),
    w.getUTCHours(),
    w.getUTCMinutes(),
    w.getUTCSeconds(),
    w.getUTCMilliseconds(),
  );

  return timezone ? fromZonedTime(local, timezone) : local;
}

/** Moves a wall time back one year, landing on Feb 28 from Feb 29 like `subYears`. */
function subWallYear(wallTime: number) {
  const d = new Date(wallTime);
  const year = d.getUTCFullYear() - 1;
  const month = d.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  d.setUTCFullYear(year, month, Math.min(d.getUTCDate(), lastDay));

  return +d;
}

/**
 * The period to compare a range against: the one just before it (`prev`) or the same dates a year
 * earlier (`yoy`).
 *
 * Pass the dates as real instants with the range's `timezone` (the server), or omit `timezone` when
 * the dates already hold that zone's wall-clock time in the runtime's zone (the browser, via
 * `toZonedTime`).
 */
export function getCompareDate(
  compare: string,
  startDate: Date,
  endDate: Date,
  now?: Date,
  timezone?: string,
) {
  const tz = timezone && isValidTimezone(timezone) ? normalizeTimezone(timezone) : undefined;

  // A range that starts at midnight covers whole days, weeks or months. It is measured in
  // wall-clock time, so a daylight saving change inside it (a 23 or 25 hour day) can't move the
  // previous period off midnight. Any other range, such as the last 24 hours, keeps its exact length.
  const isCalendarRange = toWallTime(startDate, tz) % DAY_MS === 0;
  const toTime = (date: Date) => (isCalendarRange ? toWallTime(date, tz) : +date);
  const fromTime = (time: number) => (isCalendarRange ? fromWallTime(time, tz) : new Date(time));

  const start = toTime(startDate);
  // Ranges include both ends, so a period is one millisecond longer than endDate - startDate.
  const length = toTime(endDate) - start + 1;
  // With `now`, compare only the elapsed part, in whole hours so that ClickHouse's hourly
  // rollups and relational raw events cover exactly the same window.
  const compared =
    now && now < endDate
      ? Math.max(0, Math.floor((toTime(now) - start) / HOUR_MS) * HOUR_MS)
      : length;

  if (compare === 'yoy') {
    if (!isCalendarRange) {
      return {
        compare,
        startDate: subYears(startDate, 1),
        endDate: subYears(new Date(+startDate + compared - 1), 1),
      };
    }

    return {
      compare,
      startDate: fromTime(subWallYear(start)),
      endDate: fromTime(subWallYear(start + compared - 1)),
    };
  }

  if (compare === 'prev') {
    const compareStart = start - length;

    return {
      compare,
      startDate: fromTime(compareStart),
      endDate: fromTime(compareStart + compared - 1),
    };
  }

  return {};
}

export function getDayOfWeekAsDate(dayOfWeek: number) {
  const startOfWeekDay = startOfWeek(new Date());
  const daysToAdd = [0, 1, 2, 3, 4, 5, 6].indexOf(dayOfWeek);
  let currentDate = addDays(startOfWeekDay, daysToAdd);

  // Ensure we're not returning a past date
  if (isSameDay(currentDate, startOfWeekDay)) {
    currentDate = addDays(currentDate, 7);
  }

  return currentDate;
}

export function formatDate(
  date: string | number | Date,
  dateFormat: string = 'PPpp',
  locale = 'en-US',
) {
  return format(typeof date === 'string' ? new Date(date) : date, dateFormat, {
    locale: getDateLocale(locale),
  });
}

// Backend bucket values are already zone-shifted and stamped with a literal "Z",
// so they must be read back via UTC getters, not the browser's own zone. Values
// without a "Z" (e.g. PropertyDateChart's own bucket keys) are read as-is.
export function parseBackendDate(value: string | number | Date): Date {
  return typeof value === 'string' && value.endsWith('Z')
    ? toZonedTime(new Date(value), 'UTC')
    : new Date(value);
}

export function generateTimeSeries(
  data: { x: string; y: number; d?: string }[],
  minDate: Date,
  maxDate: Date,
  unit: string,
  locale: string,
) {
  const add = DATE_FUNCTIONS[unit].add;
  const start = DATE_FUNCTIONS[unit].start;
  const fmt = DATE_FORMATS[unit];

  let current = start(minDate);
  const end = start(maxDate);

  const timeseries: string[] = [];

  while (isBefore(current, end) || isEqual(current, end)) {
    timeseries.push(formatDate(current, fmt, locale));
    current = add(current, 1);
  }

  const lookup = new Map(
    data.map(({ x, y, d }) => [formatDate(parseBackendDate(x), fmt, locale), { x, y, d }]),
  );

  return timeseries.map(t => {
    const { x, y, d } = lookup.get(t) || {};

    return { x: t, d: d ?? x, y: y ?? null };
  });
}

const BUCKET_FORMAT = "yyyy-MM-dd'T'HH:mm:ss";

// Places each comparison bucket at the same position in the current period (hour N of
// yesterday under hour N of today), so an empty bucket in either period cannot shift the
// series. Buckets are zero-filled through endDate and omitted after it, so the comparison
// stops where the current period does. All dates are wall-clock dates in the display timezone.
export function alignCompareSeries(
  data: { x: string; y: number }[],
  compareStartDate: Date,
  startDate: Date,
  endDate: Date,
  unit: string,
) {
  const { add, diff, start } = DATE_FUNCTIONS[unit];
  const compareStart = start(compareStartDate);
  const currentStart = start(startDate);
  const values = new Map(
    data.map(({ x, y }) => [diff(start(parseBackendDate(x)), compareStart), { x, y }]),
  );
  const count = diff(start(endDate), currentStart) + 1;

  return Array.from({ length: Math.max(0, count) }, (_, i) => ({
    x: formatDate(add(currentStart, i), BUCKET_FORMAT),
    y: values.get(i)?.y ?? 0,
    d: values.get(i)?.x ?? formatDate(add(compareStart, i), BUCKET_FORMAT),
  }));
}

export function getDateRangeValue(startDate: Date, endDate: Date) {
  return `range:${startDate.getTime()}:${endDate.getTime()}`;
}

export function getMonthDateRangeValue(date: Date) {
  return getDateRangeValue(startOfMonth(date), endOfMonth(date));
}

export function isInvalidDate(date: any) {
  return date instanceof Date && Number.isNaN(date.getTime());
}
