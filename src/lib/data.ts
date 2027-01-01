import { DATA_TYPE, DATETIME_REGEX, FIELD_LENGTH, MAX_DATA_KEYS } from './constants';
import { truncateString } from './format';
import type { DynamicDataType } from './types';

export interface KeyValueData {
  key: string;
  value: any;
  dataType: DynamicDataType;
}

export function flattenJSON(eventData: Record<string, any>): KeyValueData[] {
  function flatten(obj: Record<string, any>, parentKey: string): KeyValueData[] {
    return Object.entries(obj).flatMap(([key, value]) => {
      const fullKey = parentKey ? `${parentKey}.${key}` : key;

      if (value && typeof value === 'object' && !Array.isArray(value) && !isValidDateValue(value)) {
        return flatten(value, fullKey);
      }

      return [createKeyValue(fullKey, value)];
    });
  }

  // Each key is stored as its own row, so only the first MAX_DATA_KEYS (the documented
  // limit of 50 properties) are kept.
  return flatten(eventData, '').slice(0, MAX_DATA_KEYS);
}

export function isValidDateValue(value: string) {
  if (typeof value !== 'string' || !DATETIME_REGEX.test(value) || Number.isNaN(Date.parse(value))) {
    return false;
  }

  // Date.parse rejects impossible dates like month 13, but rolls a day past the end of
  // the month into the next one (2026-02-30 becomes 2026-03-02), so check that the
  // calendar day survives a round trip. setUTCFullYear avoids the 1900 offset Date.UTC
  // applies to years below 100.
  const [year, month, day] = value.slice(0, 10).split('-').map(Number);
  const date = new Date(0);

  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, month - 1, day);

  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export function getDataType(value: any): string {
  let type: string = typeof value;

  if (isValidDateValue(value)) {
    type = 'date';
  }

  return type;
}

export function getStringValue(value: string, dataType: number) {
  if (dataType === DATA_TYPE.number) {
    return parseFloat(value).toFixed(4);
  }

  if (dataType === DATA_TYPE.date) {
    return new Date(value).toISOString();
  }

  return value;
}

export function getStoredStringValue(value: string, dataType: number) {
  const stringValue = getStringValue(value, dataType);

  if (dataType === DATA_TYPE.array && stringValue.length > FIELD_LENGTH.stringValue) {
    return null;
  }

  return truncateString(stringValue, FIELD_LENGTH.stringValue);
}

// Postgres jsonb rejects NUL characters and unpaired surrogates (half of a cut emoji).
function cleanJSONText(text: string) {
  return text.replaceAll('\u0000', '').toWellFormed();
}

function cleanJSONItem(_: string, item: any) {
  if (typeof item === 'string') {
    return cleanJSONText(item);
  }

  if (item && typeof item === 'object' && !Array.isArray(item)) {
    return Object.fromEntries(
      Object.entries(item).map(([key, value]) => [cleanJSONText(key), value]),
    );
  }

  return item;
}

export function createKeyValue(key: string, value: any): KeyValueData {
  const type = getDataType(value);
  let dataType: DynamicDataType;
  let processedValue = value;

  switch (type) {
    case 'number':
      dataType = DATA_TYPE.number;
      break;
    case 'string':
      dataType = DATA_TYPE.string;
      break;
    case 'boolean':
      dataType = DATA_TYPE.boolean;
      processedValue = value ? 'true' : 'false';
      break;
    case 'date':
      dataType = DATA_TYPE.date;
      break;
    case 'object':
      dataType = DATA_TYPE.array;
      processedValue = JSON.stringify(value, cleanJSONItem);
      break;
    default:
      dataType = DATA_TYPE.string;
      break;
  }

  return { key, value: processedValue, dataType };
}

export function objectToArray(obj: object) {
  return Object.keys(obj).map(key => obj[key]);
}

export interface StoredDataValue {
  dataType: number;
  stringValue?: string | null;
  numberValue?: number | string | null;
  dateValue?: string | Date | null;
}

// string_value is not guaranteed for number/date rows (e.g. rows written by external integrations),
// so prefer the typed column and fall back to string_value.
export function getDisplayValue({
  dataType,
  stringValue,
  numberValue,
  dateValue,
}: StoredDataValue) {
  if (dataType === DATA_TYPE.number && numberValue !== null && numberValue !== undefined) {
    const n = Number(numberValue);
    return Number.isNaN(n) ? String(numberValue) : String(n);
  }

  if (dataType === DATA_TYPE.date && !stringValue && dateValue) {
    return new Date(dateValue).toISOString();
  }

  return stringValue ?? '';
}
