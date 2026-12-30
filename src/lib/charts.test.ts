import { describe, expect, test } from 'vitest';
import { getChartBucketIndex, renderDateLabels, renderNumberLabels } from './charts';
import { languages } from './lang';

// test for renderNumberLabels

describe('renderNumberLabels', () => {
  test.each([
    ['1000000', '1.0m'],
    ['2500000', '2.5m'],
  ])("formats numbers ≥ 1 million as 'Xm' (%s → %s)", (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });

  test.each([['150000', '150k']])("formats numbers ≥ 100K as 'Xk' (%s → %s)", (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });

  test.each([
    ['12500', '12.5k'],
  ])("formats numbers ≥ 10K as 'X.Xk' (%s → %s)", (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });

  test.each([['1500', '1.50k']])("formats numbers ≥ 1K as 'X.XXk' (%s → %s)", (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });

  test.each([
    ['999', '999'],
  ])('calls formatNumber for values < 1000 (%s → %s)', (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });

  test.each([
    ['0', '0'],
    ['-5000', '-5000'],
  ])('handles edge cases correctly (%s → %s)', (input, expected) => {
    expect(renderNumberLabels(input)).toBe(expected);
  });
});

describe('renderDateLabels', () => {
  const dayLabel = (locale: string, date: Date) =>
    renderDateLabels('day', locale)('', 0, [{ value: date }]);

  test.each([
    ['en-US', 'Oct 5'],
    ['de-DE', '5. Okt.'],
    ['ja-JP', '10/05'],
    ['pl-PL', '5 paź'],
    ['pt-PT', '5 de out'],
    ['ru-RU', '5 окт.'],
    ['el-GR', '5 Οκτ'],
    ['fa-IR', '5 اکتـ'],
    ['th-TH', '5 ต.ค.'],
  ])('shows the day and month without the year (%s → %s)', (locale, expected) => {
    expect(dayLabel(locale, new Date(2026, 9, 5))).toBe(expected);
  });

  test.each(Object.keys(languages))('labels a day the same way in every year (%s)', locale => {
    const labels = (year: number) =>
      Array.from({ length: 365 }, (_, i) => dayLabel(locale, new Date(year, 0, i + 1)));

    expect(new Set(labels(2026)).size).toBe(365);
    expect(labels(2027)).toEqual(labels(2026));
  });
});

describe('getChartBucketIndex', () => {
  test('places an annotation in its monthly data bucket', () => {
    const data = [{ x: '2026-08' }, { x: '2026-09' }];

    expect(getChartBucketIndex(data, new Date('2026-08-27T07:00:00.000Z'))).toBe(0);
  });
});
