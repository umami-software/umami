import Papa from 'papaparse';

// Tracked values such as UTM tags and event names come from visitors. escapeFormulae prefixes
// cells starting with =, +, -, @, tab or carriage return with a single quote, so spreadsheet
// apps don't run them as formulas.
export function toCsv(data: Record<string, unknown>[], config?: Record<string, unknown>) {
  return Papa.unparse(data, { ...config, escapeFormulae: true });
}
