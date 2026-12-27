import { describe, expect, test } from 'vitest';
import { parseDateRange } from './dates';

describe('parseDateRange', () => {
  test('a date-only endAt covers the whole end day (UTC)', () => {
    const range = parseDateRange({ startAt: '2026-12-01', endAt: '2026-12-03' });

    expect(new Date(range.startAt).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(new Date(range.endAt).toISOString()).toBe('2026-12-03T23:59:59.999Z');
  });

  test('a single-day date-only range is valid', () => {
    const range = parseDateRange({ startAt: '2026-12-02', endAt: '2026-12-02' });

    expect(new Date(range.startAt).toISOString()).toBe('2026-12-02T00:00:00.000Z');
    expect(new Date(range.endAt).toISOString()).toBe('2026-12-02T23:59:59.999Z');
  });

  test('full timestamps pass through unchanged', () => {
    const range = parseDateRange({
      startAt: '2026-12-01T00:00:00Z',
      endAt: '2026-12-03T23:59:59Z',
    });

    expect(new Date(range.startAt).toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(new Date(range.endAt).toISOString()).toBe('2026-12-03T23:59:59.000Z');
  });

  test('an omitted endAt defaults to now', () => {
    const before = Date.now();
    const range = parseDateRange({ startAt: '2026-12-01' });

    expect(range.endAt).toBeGreaterThanOrEqual(before);
    expect(range.endAt).toBeLessThanOrEqual(Date.now());
  });

  test('endAt at or before startAt still throws', () => {
    expect(() =>
      parseDateRange({ startAt: '2026-12-03T00:00:00Z', endAt: '2026-12-03T00:00:00Z' }),
    ).toThrow();
    expect(() => parseDateRange({ startAt: '2026-12-03', endAt: '2026-12-02' })).toThrow();
  });
});
