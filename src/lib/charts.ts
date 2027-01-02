import { formatDate } from '@/lib/date';
import { formatLongNumber } from '@/lib/format';
import { getDateLocale } from '@/lib/lang';

export function renderNumberLabels(label: string) {
  return +label > 1000 ? formatLongNumber(+label) : label;
}

// The locale's medium date pattern without the year and the separators or quoted words next to it.
function getDayFormat(locale: string) {
  return getDateLocale(locale)
    .formatLong.date({ width: 'medium' })
    .replace(/^y+(?:'[^']*'|[^\w'])*|(?:'[^']*'|[^\w'])*y+.*$/, '');
}

export function renderDateLabels(unit: string, locale: string) {
  return (label: string, index: number, values: any[]) => {
    const d = new Date(values[index].value);

    switch (unit) {
      case 'minute':
      case 'hour':
        return formatDate(d, 'p', locale);
      case 'day':
        return formatDate(d, getDayFormat(locale), locale);
      case 'month':
        return formatDate(d, 'MMM', locale);
      case 'year':
        return formatDate(d, 'yyyy', locale);
      default:
        return label;
    }
  };
}

export function getChartBucketIndex(data: any[], date: Date) {
  let index = -1;

  for (let i = 0; i < data.length; i++) {
    const timestamp = new Date(data[i]?.x ?? data[i]).getTime();

    if (!Number.isFinite(timestamp)) continue;
    if (timestamp > date.getTime()) break;

    index = i;
  }

  return index;
}
