import { toUnicode } from 'punycode';
import { DEFAULT_CURRENCY } from './constants';

export function parseTime(val: number) {
  const days = ~~(val / 86400);
  const hours = ~~(val / 3600) - days * 24;
  const minutes = ~~(val / 60) - days * 1440 - hours * 60;
  const seconds = ~~val - days * 86400 - hours * 3600 - minutes * 60;
  const ms = (val - ~~val) * 1000;

  return {
    days,
    hours,
    minutes,
    seconds,
    ms,
  };
}

export function formatTime(val: number) {
  const { hours, minutes, seconds } = parseTime(val);
  const h = hours > 0 ? `${hours}:` : '';
  const m = hours > 0 ? minutes.toString().padStart(2, '0') : minutes;
  const s = seconds.toString().padStart(2, '0');

  return `${h}${m}:${s}`;
}

export function formatShortTime(val: number, formats = ['m', 's'], space = '') {
  const { ms } = parseTime(val);
  const units: [string, number][] = [
    ['d', 86400],
    ['h', 3600],
    ['m', 60],
    ['s', 1],
  ];
  let remaining = ~~val;
  let t = '';

  // A unit left out of formats carries into the next smaller one, so 3661 with ['m', 's']
  // shows as 61m1s instead of dropping the hour.
  for (const [unit, size] of units) {
    if (formats.indexOf(unit) === -1) continue;

    const amount = ~~(remaining / size);
    remaining -= amount * size;

    if (amount > 0) t += `${amount}${unit}${space}`;
  }

  if (ms > 0 && formats.indexOf('ms') !== -1) t += `${ms}ms`;

  if (!t) {
    return `0${formats[formats.length - 1]}`;
  }

  return t;
}

export function formatNumber(n: string | number) {
  return Number(n).toFixed(0);
}

export function formatLongNumber(value: number) {
  const n = Number(value);

  // Each threshold is lowered by half of the smaller format's last digit, so values
  // that round up move to the larger format instead of showing as 1000k or 100.0k.
  if (n >= 999950000) {
    return `${(n / 1000000000).toFixed(1)}b`;
  }
  if (n >= 999500) {
    return `${(n / 1000000).toFixed(1)}m`;
  }
  if (n >= 99950) {
    return `${(n / 1000).toFixed(0)}k`;
  }
  if (n >= 9995) {
    return `${(n / 1000).toFixed(1)}k`;
  }
  if (n >= 999.5) {
    return `${(n / 1000).toFixed(2)}k`;
  }

  return formatNumber(n);
}

export function stringToColor(str: string) {
  if (!str) {
    return '#ffffff';
  }
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = str.charCodeAt(i) + ((hash << 5) - hash);
  }
  let color = '#';
  for (let i = 0; i < 3; i++) {
    const value = (hash >> (i * 8)) & 0xff;
    color += `00${value.toString(16)}`.slice(-2);
  }
  return color;
}

export function formatCurrency(value: number, currency: string, locale = 'en-US') {
  let formattedValue: Intl.NumberFormat;

  try {
    formattedValue = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: currency,
    });
  } catch {
    // Fallback to default currency format if an error occurs
    formattedValue = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: DEFAULT_CURRENCY,
    });
  }

  return formattedValue.format(value);
}

export function formatLongCurrency(value: number, currency: string, locale = 'en-US') {
  const n = Number(value);

  if (n >= 1000000000) {
    return `${formatCurrency(n / 1000000000, currency, locale)}b`;
  }
  if (n >= 1000000) {
    return `${formatCurrency(n / 1000000, currency, locale)}m`;
  }
  if (n >= 1000) {
    return `${formatCurrency(n / 1000, currency, locale)}k`;
  }

  return formatCurrency(n, currency, locale);
}

export function decodePunycodeDomain(domain?: string | null) {
  if (!domain) {
    return domain;
  }

  try {
    return toUnicode(domain);
  } catch {
    return domain;
  }
}

/**
 * Converts an internationalized domain to the punycode form browsers report as
 * hostname. Anything that is not a bare Unicode domain is returned unchanged,
 * so that DOMAIN_REGEX still rejects URLs, paths and ports.
 */
export function normalizeDomain(domain: string) {
  if (!/\P{ASCII}/u.test(domain) || /[\s/\\:?#@%]/.test(domain)) {
    return domain;
  }

  try {
    return new URL(`https://${domain}`).hostname;
  } catch {
    return domain;
  }
}

// Every value written by event collection passes through here. Postgres rejects U+0000 in text,
// which a decoded %00 in a url, utm or click id produces, so it is removed before storing.
export function truncateString<T extends string | null | undefined>(
  value: T,
  maxLength: number,
): T extends string ? string : T {
  return (
    value ? value.replaceAll('\u0000', '').substring(0, maxLength) : value
  ) as T extends string ? string : T;
}
