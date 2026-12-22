import { describe, expect, test } from 'vitest';
import { toCsv, toSpreadsheetCsv } from './csv';

// Metric names such as UTM tags and event names are sent by visitors without signing in.
// A CSV cell starting with a formula character would run as a formula when the downloaded
// file is opened in a spreadsheet, so every CSV we produce must escape it.
describe('toCsv', () => {
  test.each(['=1+1', '+1', '-1+1', '@SUM(A1)', '\t=1', '\r=1'])(
    'prefixes %j with a single quote',
    value => {
      expect(toCsv([{ name: value }])).toBe(`name\r\n"'${value}"`);
    },
  );

  test('leaves ordinary text, numbers and empty values unchanged', () => {
    expect(
      toCsv([
        { name: 'newsletter', visitors: 3 },
        { name: '', visitors: -1 },
      ]),
    ).toBe('name,visitors\r\nnewsletter,3\r\n,-1');
  });

  // The export route passes its own options; they must not turn the escaping off.
  test('keeps escaping when other options are passed', () => {
    expect(toCsv([{ name: '=1+1' }], { header: true, skipEmptyLines: true })).toBe(
      `name\r\n"'=1+1"`,
    );
  });
});

// Arabic event names and page titles exported from a dashboard in Arabic opened as mojibake
// in Excel because the file had no UTF-8 BOM.
describe('toSpreadsheetCsv', () => {
  test('starts with a UTF-8 BOM and keeps Arabic text and escaping', () => {
    const csv = toSpreadsheetCsv([{ name: 'زيارة الصفحة', note: '=1+1' }]);
    const bytes = new TextEncoder().encode(csv);

    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    expect(csv.slice(1)).toBe(`name,note\r\nزيارة الصفحة,"'=1+1"`);
  });
});
