import { fromZonedTime } from 'date-fns-tz';
import { describe, expect, test } from 'vitest';
import { getEventSource, hasSubHourUtcOffset } from './clickhouse-rollup';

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

  test('detects historical multi-year sub-hour shifts between endpoints', () => {
    // Asia/Pyongyang used UTC+08:30 from 2015-08-15 to 2018-05-05 (UTC+09:00 before and after)
    expect(
      hasSubHourUtcOffset(
        'Asia/Pyongyang',
        new Date('2014-01-01T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
      ),
    ).toBe(true);

    // America/Caracas used UTC-04:30 from 2007-12-09 to 2016-05-01 (UTC-04:00 before and after)
    expect(
      hasSubHourUtcOffset(
        'America/Caracas',
        new Date('2006-01-01T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
      ),
    ).toBe(true);

    // Modern post-2018 Pyongyang range stays whole-hour aligned (+09:00)
    expect(
      hasSubHourUtcOffset(
        'Asia/Pyongyang',
        new Date('2025-01-01T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
      ),
    ).toBe(false);

    // Pathological multi-century range stays fast and bounded
    expect(
      hasSubHourUtcOffset(
        'America/New_York',
        new Date('1970-01-01T00:00:00.000Z'),
        new Date('2999-01-01T00:00:00.000Z'),
      ),
    ).toBe(false);
  });
});

describe('getEventSource', () => {
  test('uses raw events for India overview stats and custom ranges when timezone is passed (#5024)', () => {
    const dayStart = fromZonedTime('2026-12-20 00:00:00', 'Asia/Calcutta');
    const dayEnd = fromZonedTime('2026-12-20 23:59:59.999', 'Asia/Calcutta');
    const customStart = fromZonedTime('2026-12-20 05:42:00', 'Asia/Calcutta');
    const customEnd = fromZonedTime('2026-12-20 17:17:00', 'Asia/Calcutta');

    expect(
      getEventSource({ startDate: dayStart, endDate: dayEnd, timezone: 'Asia/Calcutta' }),
    ).toBe('website_event');
    expect(
      getEventSource(
        { startDate: customStart, endDate: customEnd, timezone: 'Asia/Calcutta' },
        { bucketUnit: 'hour' },
      ),
    ).toBe('website_event');
    expect(
      getEventSource({ startDate: customStart, endDate: customEnd, timezone: 'Asia/Calcutta' }),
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

  test('keeps using the hourly rollup for whole-hour zones and ranges without relying on boundary heuristics', () => {
    const startDate = fromZonedTime('2026-12-20 00:00:00', 'America/New_York');
    const endDate = fromZonedTime('2026-12-20 23:59:59.999', 'America/New_York');

    expect(getEventSource({ startDate, endDate })).toBe('website_event_stats_hourly');
    expect(
      getEventSource({ startDate, endDate, timezone: 'America/New_York' }, { bucketUnit: 'hour' }),
    ).toBe('website_event_stats_hourly');
    // Whole-hour timezone with mid-hour custom bounds (e.g. post-reset or rolling) stays on rollup
    expect(
      getEventSource({
        startDate: new Date('2026-12-20T14:30:00.000Z'),
        endDate: new Date('2026-12-20T20:42:00.000Z'),
        timezone: 'UTC',
      }),
    ).toBe('website_event_stats_hourly');
  });
});
