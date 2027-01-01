import { describe, expect, test } from 'vitest';
import { DATA_TYPE, FIELD_LENGTH, MAX_DATA_KEYS } from './constants';
import { flattenJSON, getDisplayValue, getStoredStringValue, isValidDateValue } from './data';

// An impossible date classified as a date makes toISOString throw after the event row is written.
describe('isValidDateValue', () => {
  test('accepts real ISO datetimes', () => {
    expect(isValidDateValue('2026-05-18T10:30:00Z')).toBe(true);
    expect(isValidDateValue('2026-05-18T10:30:00.123+02:00')).toBe(true);
  });

  test('rejects regex-valid but impossible datetimes', () => {
    expect(isValidDateValue('2026-13-01T00:00:00Z')).toBe(false);
    expect(isValidDateValue('2026-01-32T00:00:00Z')).toBe(false);
    expect(isValidDateValue('2026-01-01T25:00:00Z')).toBe(false);
  });

  // Date.parse rolls a day past the end of the month into the next month instead of
  // failing, so these used to be stored as a different date than the one sent.
  test('rejects days that do not exist in their month', () => {
    expect(isValidDateValue('2026-02-30T00:00:00Z')).toBe(false);
    expect(isValidDateValue('2025-02-29T00:00:00Z')).toBe(false);
    expect(isValidDateValue('2026-04-31T00:00:00Z')).toBe(false);
    expect(isValidDateValue('2024-02-29T00:00:00Z')).toBe(true);
  });

  test('a day that does not exist is stored as a string, not shifted', () => {
    const [entry] = flattenJSON({ when: '2026-02-30T00:00:00Z' });

    expect(entry.dataType).toBe(DATA_TYPE.string);
    expect(getStoredStringValue(entry.value, entry.dataType)).toBe('2026-02-30T00:00:00Z');
  });

  test('impossible datetimes are stored as strings instead of throwing', () => {
    const [entry] = flattenJSON({ when: '2026-13-01T00:00:00Z' });

    expect(entry.dataType).toBe(DATA_TYPE.string);
    expect(getStoredStringValue(entry.value, entry.dataType)).toBe('2026-13-01T00:00:00Z');
  });
});

describe('getStoredStringValue', () => {
  test('truncates oversized string values to the storage limit', () => {
    expect(
      getStoredStringValue('x'.repeat(FIELD_LENGTH.stringValue + 25), DATA_TYPE.string),
    ).toHaveLength(FIELD_LENGTH.stringValue);
  });

  test('drops oversized array payloads instead of storing invalid truncated JSON', () => {
    const oversizedArray = JSON.stringify([`x${'y'.repeat(FIELD_LENGTH.stringValue)}`]);

    expect(getStoredStringValue(oversizedArray, DATA_TYPE.array)).toBeNull();
  });
});

// One such value stored in a property made every Postgres report that reads the property fail.
describe('array values with characters jsonb rejects', () => {
  test('removes NUL characters', () => {
    const [entry] = flattenJSON({ tags: ['a\u0000b', 'c'] });

    expect(entry.value).toBe('["ab","c"]');
  });

  test('replaces half of an emoji and keeps a whole one', () => {
    const [entry] = flattenJSON({ tags: ['😀', '😀'.slice(0, 1)] });

    expect(entry.value).toBe('["😀","\ufffd"]');
  });

  test('cleans the keys of objects inside an array', () => {
    const half = '😀'.slice(0, 1);
    const [entry] = flattenJSON({ tags: [{ 'a\u0000b': 'c', [half]: [{ [half]: 1 }] }] });

    expect(entry.value).toBe('[{"ab":"c","\ufffd":[{"\ufffd":1}]}]');
  });
});

describe('getDisplayValue', () => {
  test('uses number_value for numbers when string_value is missing', () => {
    expect(
      getDisplayValue({ dataType: DATA_TYPE.number, stringValue: null, numberValue: 20 }),
    ).toBe('20');
  });

  test('normalizes stored numbers instead of showing padded string_value', () => {
    expect(
      getDisplayValue({
        dataType: DATA_TYPE.number,
        stringValue: '19.9900',
        numberValue: '19.9900',
      }),
    ).toBe('19.99');
  });

  test('falls back to string_value when number_value is missing', () => {
    expect(getDisplayValue({ dataType: DATA_TYPE.number, stringValue: '5.0000' })).toBe('5.0000');
  });

  test('uses date_value when string_value is missing', () => {
    expect(
      getDisplayValue({
        dataType: DATA_TYPE.date,
        stringValue: null,
        dateValue: '2026-10-06T18:36:35.000Z',
      }),
    ).toBe('2026-10-06T18:36:35.000Z');
  });

  test('returns string_value for strings', () => {
    expect(getDisplayValue({ dataType: DATA_TYPE.string, stringValue: 'USD' })).toBe('USD');
  });

  test('returns an empty string when nothing is stored', () => {
    expect(getDisplayValue({ dataType: DATA_TYPE.string, stringValue: null })).toBe('');
  });
});

// Every flattened key becomes its own stored row, so an unbounded payload turns one small
// request into thousands of rows. The limit matches the documented 50 properties.
describe('flattenJSON key limit', () => {
  const keys = (count: number, prefix = 'k') =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i}`, i]));

  test('keeps every key up to the limit', () => {
    expect(MAX_DATA_KEYS).toBe(50);
    expect(flattenJSON(keys(MAX_DATA_KEYS))).toHaveLength(MAX_DATA_KEYS);
  });

  test('keeps only the first keys past the limit', () => {
    const result = flattenJSON(keys(10_000));

    expect(result).toHaveLength(MAX_DATA_KEYS);
    expect(result[0].key).toBe('k0');
    expect(result[MAX_DATA_KEYS - 1].key).toBe(`k${MAX_DATA_KEYS - 1}`);
  });

  test('counts nested keys toward the limit', () => {
    const result = flattenJSON({ a: keys(40), b: keys(40) });

    expect(result).toHaveLength(MAX_DATA_KEYS);
    expect(result.at(-1)?.key).toBe('b.k9');
  });

  test('counts an array as one key', () => {
    expect(flattenJSON({ list: Array.from({ length: 500 }, (_, i) => i) })).toHaveLength(1);
  });
});
