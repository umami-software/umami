import { fromZonedTime } from 'date-fns-tz';
import { describe, expect, test } from 'vitest';
import { getEventSource, hasSubHourRangeBoundary, hasSubHourUtcOffset } from './clickhouse-rollup';

describe('hasSubHourUtcOffset', () => {
  test.each([
    'Asia/Calcutta',
    'Asia/Kolkata',
    'asia/calcutta',
    'Asia/Kathmandu',
    'Asia/Katmandu',
    'Asia/Tehran',
    'Asia/Kabul',
    'Asia/Yangon',
    'Asia/Rangoon',
    'Asia/Colombo',
    'Australia/Adelaide',
    'Australia/Broken_Hill',
    'Australia/Darwin',
    'Australia/Eucla',
    'America/St_Johns',
    'Pacific/Chatham',
    'Pacific/Marquesas',
    'Indian/Cocos',
    '+05:30',
    '+05:45',
    '+0545',
    '-03:30',
    '-0330',
  ])('detects sub-hour UTC offset for %s', timezone => {
    expect(hasSubHourUtcOffset(timezone)).toBe(true);
  });

  test.each([
    undefined,
    '',
    '   ',
    'UTC',
    'utc',
    'Etc/UTC',
    'etc/utc',
    'Z',
    'America/New_York',
    'Europe/London',
    'Europe/Berlin',
    'Asia/Tokyo',
    'Pacific/Auckland',
    '+02:00',
    '-05:00',
    '-05',
    '+25:00',
    '+05:99',
    'Not/A_Zone',
  ])('treats %s as hour-aligned or safely ignored', timezone => {
    expect(hasSubHourUtcOffset(timezone)).toBe(false);
  });

  test('handles Australia/Lord_Howe 30-minute DST transitions accurately', () => {
    // Summer DST (+11:00 throughout): whole-hour aligned
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-01-10T13:00:00.000Z'),
        new Date('2026-01-15T12:59:59.999Z'),
      ),
    ).toBe(false);

    // Winter standard time (+10:30): sub-hour
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-07-10T13:30:00.000Z'),
        new Date('2026-07-15T13:29:59.999Z'),
      ),
    ).toBe(true);

    // Crossing April fall-back (+11:00 -> +10:30 at 2026-04-04T15:00:00Z), including short
    // same-day UTC windows whose local-wall-time interpretation would still look like +11:00
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-04-04T13:00:00.000Z'),
        new Date('2026-04-04T20:42:00.000Z'),
      ),
    ).toBe(true);
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-04-04T14:59:59.000Z'),
        new Date('2026-04-04T15:00:00.000Z'),
      ),
    ).toBe(true);
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-04-04T13:00:00.000Z'),
        new Date('2026-04-06T13:29:59.999Z'),
      ),
    ).toBe(true);

    // Pure summer window ending immediately before fall-back (still +11:00 throughout)
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-04-04T13:00:00.000Z'),
        new Date('2026-04-04T14:59:59.999Z'),
      ),
    ).toBe(false);

    // Crossing October spring-forward (+10:30 -> +11:00 at 2026-10-03T15:30:00Z), even when
    // both endpoints fall on whole UTC hours
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-10-03T15:00:00.000Z'),
        new Date('2026-10-03T20:00:00.000Z'),
      ),
    ).toBe(true);
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-10-03T13:30:00.000Z'),
        new Date('2026-10-05T12:59:59.999Z'),
      ),
    ).toBe(true);

    // Pure summer window starting after spring-forward (still +11:00 throughout)
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-10-03T16:00:00.000Z'),
        new Date('2026-10-03T20:00:00.000Z'),
      ),
    ).toBe(false);

    // Mid-window DST crossing: both endpoints are +11:00 whole-hour, interior spans +10:30 winter
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-04-04T13:00:00.000Z'),
        new Date('2026-10-04T12:59:59.999Z'),
      ),
    ).toBe(true);

    // Full year starting and ending in +11:00 DST still spans +10:30 winter
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2026-01-01T13:00:00.000Z'),
        new Date('2026-12-31T12:59:59.999Z'),
      ),
    ).toBe(true);

    // Multi-year range starting late 2025 (+11:00) and ending early 2027 (+11:00) spans 2026 winter
    expect(
      hasSubHourUtcOffset(
        'Australia/Lord_Howe',
        new Date('2025-11-01T13:00:00.000Z'),
        new Date('2027-02-01T12:59:59.999Z'),
      ),
    ).toBe(true);

    // Without range bounds, conservatively detects sub-hour offset
    expect(hasSubHourUtcOffset('Australia/Lord_Howe')).toBe(true);
  });

  test('keeps whole-hour DST timezones on the rollup across transitions', () => {
    expect(
      hasSubHourUtcOffset(
        'America/New_York',
        new Date('2026-03-07T05:00:00.000Z'),
        new Date('2026-03-10T03:59:59.999Z'),
      ),
    ).toBe(false);

    expect(
      hasSubHourUtcOffset(
        'Europe/London',
        new Date('2026-10-24T00:00:00.000Z'),
        new Date('2026-10-27T00:59:59.999Z'),
      ),
    ).toBe(false);
  });
});

describe('hasSubHourRangeBoundary', () => {
  test.each([
    ['Asia/Calcutta (+05:30)', 'Asia/Calcutta'],
    ['Asia/Kathmandu (+05:45)', 'Asia/Kathmandu'],
    ['Australia/Adelaide (+10:30)', 'Australia/Adelaide'],
    ['America/St_Johns (-03:30)', 'America/St_Johns'],
    ['Australia/Eucla (+08:45)', 'Australia/Eucla'],
    ['Pacific/Chatham (+13:45)', 'Pacific/Chatham'],
  ])('detects calendar day boundaries for %s without needing timezone', (_, timezone) => {
    const startDate = fromZonedTime('2026-12-20 00:00:00', timezone);
    const endDate = fromZonedTime('2026-12-20 23:59:59.999', timezone);
    expect(hasSubHourRangeBoundary(startDate, endDate)).toBe(true);
  });

  test('detects second-precision and exact quarter-hour end boundaries', () => {
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-12-20T00:00:00.000Z'),
        new Date('2026-12-20T18:29:59.000Z'),
      ),
    ).toBe(true);

    expect(
      hasSubHourRangeBoundary(
        new Date('2026-12-20T00:00:00.000Z'),
        new Date('2026-12-20T18:30:00.000Z'),
      ),
    ).toBe(true);
  });

  test('detects single sub-hour boundary across Lord Howe DST transition without timezone', () => {
    // Starts in +11:00 (whole UTC hour), ends in +10:30 (:29:59.999Z)
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-04-04T13:00:00.000Z'),
        new Date('2026-04-06T13:29:59.999Z'),
      ),
    ).toBe(true);
  });

  test('returns false for whole-hour boundaries, post-reset ranges, rolling now, and invalid dates', () => {
    // Whole-hour UTC and New York calendar ranges
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-12-20T00:00:00.000Z'),
        new Date('2026-12-20T23:59:59.999Z'),
      ),
    ).toBe(false);
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-12-20T05:00:00.000Z'),
        new Date('2026-12-21T04:59:59.999Z'),
      ),
    ).toBe(false);

    // Mid-hour website reset >24h ago (intentional rollup resumption)
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-09-01T14:23:00.000Z'),
        new Date('2026-09-02T00:00:00.000Z'),
      ),
    ).toBe(false);

    // Rolling now timestamps
    expect(
      hasSubHourRangeBoundary(
        new Date('2026-10-01T14:23:45.678Z'),
        new Date('2026-10-08T14:23:45.678Z'),
      ),
    ).toBe(false);

    // Missing or invalid dates
    expect(hasSubHourRangeBoundary(undefined, undefined)).toBe(false);
    expect(hasSubHourRangeBoundary(new Date(Number.NaN), new Date(Number.NaN))).toBe(false);
  });
});

describe('getEventSource', () => {
  test('uses raw events for India overview stats (no timezone) and charts (with timezone) (#5024)', () => {
    const startDate = fromZonedTime('2026-12-20 00:00:00', 'Asia/Calcutta');
    const endDate = fromZonedTime('2026-12-20 23:59:59.999', 'Asia/Calcutta');

    expect(getEventSource({ startDate, endDate })).toBe('website_event');
    expect(
      getEventSource({ startDate, endDate, timezone: 'Asia/Calcutta' }, { bucketUnit: 'hour' }),
    ).toBe('website_event');
  });

  test('uses raw events when Australia/Lord_Howe crosses into UTC+10:30 mid-range', () => {
    expect(
      getEventSource({
        timezone: 'Australia/Lord_Howe',
        startDate: new Date('2026-04-04T13:00:00.000Z'),
        endDate: new Date('2026-04-04T20:42:00.000Z'),
      }),
    ).toBe('website_event');

    expect(
      getEventSource({
        timezone: 'Australia/Lord_Howe',
        startDate: new Date('2026-10-03T15:00:00.000Z'),
        endDate: new Date('2026-10-03T20:00:00.000Z'),
      }),
    ).toBe('website_event');
  });

  test('keeps using the hourly rollup for whole-hour zones and ranges', () => {
    const startDate = fromZonedTime('2026-12-20 00:00:00', 'America/New_York');
    const endDate = fromZonedTime('2026-12-20 23:59:59.999', 'America/New_York');

    expect(getEventSource({ startDate, endDate })).toBe('website_event_stats_hourly');
    expect(
      getEventSource({ startDate, endDate, timezone: 'America/New_York' }, { bucketUnit: 'hour' }),
    ).toBe('website_event_stats_hourly');
  });
});
