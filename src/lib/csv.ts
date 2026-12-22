import Papa from 'papaparse';

// Tracked values such as UTM tags and event names come from visitors. escapeFormulae prefixes
// cells starting with =, +, -, @, tab or carriage return with a single quote, so spreadsheet
// apps don't run them as formulas.
export function toCsv(data: Record<string, unknown>[], config?: Record<string, unknown>) {
  return Papa.unparse(data, { ...config, escapeFormulae: true });
}

// Excel opens a CSV without a BOM as the system ANSI codepage, so Arabic, Persian and other
// non-Latin text shows as mojibake. Files meant to be opened in a spreadsheet get the UTF-8 BOM.
export function toSpreadsheetCsv(
  data: Record<string, unknown>[],
  config?: Record<string, unknown>,
) {
  return `\uFEFF${toCsv(data, config)}`;
}
