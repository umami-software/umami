import { expect, test } from 'vitest';
import * as format from './format';

test('parseTime', () => {
  expect(format.parseTime(86400 + 3600 + 60 + 1)).toEqual({
    days: 1,
    hours: 1,
    minutes: 1,
    seconds: 1,
    ms: 0,
  });
});

test('formatTime', () => {
  expect(format.formatTime(3600 + 60 + 1)).toBe('1:01:01');
});

test('formatShortTime', () => {
  expect(format.formatShortTime(60 + 1)).toBe('1m1s');
  expect(format.formatShortTime(3600 + 60 + 1)).toBe('61m1s');
  expect(format.formatShortTime(86400 + 3600 + 60 + 1, ['m', 's'], ' ')).toBe('1501m 1s ');

  expect(format.formatShortTime(3600 + 60 + 1, ['h', 'm', 's'])).toBe('1h1m1s');
  expect(format.formatShortTime(86400 + 3600 + 60 + 1, ['h', 'm', 's'])).toBe('25h1m1s');
  expect(format.formatShortTime(86400 + 3600 + 60 + 1, ['d', 'h', 'm', 's'])).toBe('1d1h1m1s');

  expect(format.formatShortTime(0)).toBe('0s');
  expect(format.formatShortTime(3600)).toBe('60m');
});

test('formatNumber', () => {
  expect(format.formatNumber('10.2')).toBe('10');
  expect(format.formatNumber('10.5')).toBe('11');
});

test('formatLongNumber', () => {
  expect(format.formatLongNumber(1000000000)).toBe('1.0b');
  expect(format.formatLongNumber(2500000000)).toBe('2.5b');
  expect(format.formatLongNumber(1200000)).toBe('1.2m');
  expect(format.formatLongNumber(575000)).toBe('575k');
  expect(format.formatLongNumber(10500)).toBe('10.5k');
  expect(format.formatLongNumber(1200)).toBe('1.20k');
});

test('formatLongNumber moves values that round up to the next format', () => {
  expect(format.formatLongNumber(999999999)).toBe('1.0b');
  expect(format.formatLongNumber(999999)).toBe('1.0m');
  expect(format.formatLongNumber(99999)).toBe('100k');
  expect(format.formatLongNumber(9999)).toBe('10.0k');
  expect(format.formatLongNumber(999.6)).toBe('1.00k');

  expect(format.formatLongNumber(999949999)).toBe('999.9m');
  expect(format.formatLongNumber(999499)).toBe('999k');
  expect(format.formatLongNumber(99949)).toBe('99.9k');
  expect(format.formatLongNumber(9994)).toBe('9.99k');
  expect(format.formatLongNumber(999)).toBe('999');
});

test('stringToColor', () => {
  expect(format.stringToColor('hello')).toBe('#d218e9');
  expect(format.stringToColor('goodbye')).toBe('#11e956');
});

test('truncateString', () => {
  expect(format.truncateString('hello', 3)).toBe('hel');
  expect(format.truncateString(undefined, 3)).toBeUndefined();
});

// Postgres text can't hold U+0000, and a decoded %00 in a tracked url produces one.
test('truncateString removes NUL characters before truncating', () => {
  expect(format.truncateString('/file.php\u0000.jpg', 100)).toBe('/file.php.jpg');
  expect(format.truncateString('\u0000\u0000abc', 2)).toBe('ab');
  expect(format.truncateString('\u0000', 3)).toBe('');
});

test('decodePunycodeDomain', () => {
  expect(format.decodePunycodeDomain('xn--bcher-kva.example')).toBe('bücher.example');
  expect(format.decodePunycodeDomain('example.com')).toBe('example.com');
  expect(format.decodePunycodeDomain(undefined)).toBeUndefined();
});

test.each([
  ['bücher.example', 'xn--bcher-kva.example'],
  ['BÜCHER.example', 'xn--bcher-kva.example'],
  ['bu\u0308cher.example', 'xn--bcher-kva.example'],
  ['www.bücher.example', 'www.xn--bcher-kva.example'],
  ['straße.de', 'xn--strae-oqa.de'],
  ['пример.рф', 'xn--e1afmkfd.xn--p1ai'],
  ['café.example', 'xn--caf-dma.example'],
  ['例え.テスト', 'xn--r8jz45g.xn--zckzah'],
  ['例え。テスト', 'xn--r8jz45g.xn--zckzah'],
  ['مثال.إختبار', 'xn--mgbh0fb.xn--kgbechtv'],
  ['דוגמה.ישראל', 'xn--6dbbec0c.xn--4dbrk0ce'],
  ['☃.example', 'xn--n3h.example'],
])('normalizeDomain converts %s to punycode', (input, expected) => {
  expect(format.normalizeDomain(input)).toBe(expected);
});

test.each([
  '',
  'example.com',
  'Example.com',
  'localhost:3000',
  'xn--bcher-kva.example',
  'https://bücher.example',
  'bücher.example/path',
  'bücher.example:8080',
  'user@bücher.example',
  'bücher.example ',
])('normalizeDomain leaves %j unchanged', input => {
  expect(format.normalizeDomain(input)).toBe(input);
});
