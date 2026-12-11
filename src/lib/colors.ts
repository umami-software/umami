import { colord } from 'colord';
import {
  ACCENT_COLORS,
  type AccentColor,
  BASE_COLORS,
  type BaseColor,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_BASE_COLOR,
} from '@/lib/constants';

/** Tailwind CSS v4 default gray scales (hex equivalents of tailwindcss/theme.css OKLCH tokens). */
export const BASE_COLOR_PALETTES: Record<
  BaseColor,
  {
    swatch: string;
    light: { primary: string; text: string; line: string; fill: string };
    dark: { primary: string; text: string; line: string; fill: string };
  }
> = {
  neutral: {
    swatch: '#737373',
    light: { primary: '#171717', text: '#737373', line: '#e5e5e5', fill: '#fafafa' },
    dark: { primary: '#e5e5e5', text: '#a1a1a1', line: '#262626', fill: '#171717' },
  },
  slate: {
    swatch: '#62748e',
    light: { primary: '#0f172b', text: '#62748e', line: '#e2e8f0', fill: '#f8fafc' },
    dark: { primary: '#e2e8f0', text: '#90a1b9', line: '#1d293d', fill: '#0f172b' },
  },
  gray: {
    swatch: '#6a7282',
    light: { primary: '#101828', text: '#6a7282', line: '#e5e7eb', fill: '#f9fafb' },
    dark: { primary: '#e5e7eb', text: '#99a1af', line: '#1e2939', fill: '#101828' },
  },
  zinc: {
    swatch: '#71717b',
    light: { primary: '#18181b', text: '#71717b', line: '#e4e4e7', fill: '#fafafa' },
    dark: { primary: '#e4e4e7', text: '#9f9fa9', line: '#27272a', fill: '#18181b' },
  },
  stone: {
    swatch: '#79716b',
    light: { primary: '#1c1917', text: '#79716b', line: '#e7e5e4', fill: '#fafaf9' },
    dark: { primary: '#e7e5e4', text: '#a6a09b', line: '#292524', fill: '#1c1917' },
  },
};

/** Tailwind CSS v4 default chromatic 500 palette (hex equivalents of tailwindcss/theme.css). */
export const ACCENT_COLOR_HEX: Record<Exclude<AccentColor, 'neutral'>, string> = {
  red: '#fb2c36',
  orange: '#ff6900',
  amber: '#fe9a00',
  yellow: '#f0b100',
  lime: '#7ccf00',
  green: '#00c950',
  emerald: '#00bc7d',
  teal: '#00bba7',
  cyan: '#00b8db',
  sky: '#00a6f4',
  blue: '#2b7fff',
  indigo: '#615fff',
  violet: '#8e51ff',
  purple: '#ad46ff',
  fuchsia: '#e12afb',
  pink: '#f6339a',
  rose: '#ff2056',
};

export function isBaseColor(value: unknown): value is BaseColor {
  return typeof value === 'string' && (BASE_COLORS as readonly string[]).includes(value);
}

export function isAccentColor(value: unknown): value is AccentColor {
  return typeof value === 'string' && (ACCENT_COLORS as readonly string[]).includes(value);
}

export function resolveBaseColor(value: unknown): BaseColor {
  return isBaseColor(value) ? value : DEFAULT_BASE_COLOR;
}

export function resolveAccentColor(value: unknown): AccentColor {
  return isAccentColor(value) ? value : DEFAULT_ACCENT_COLOR;
}

export function hex6(str: string) {
  let h = 0x811c9dc5; // FNV-1a 32-bit offset
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = (h >>> 0) * 0x01000193; // FNV prime
  }
  // use lower 24 bits; pad to 6 hex chars
  return ((h >>> 0) & 0xffffff).toString(16).padStart(6, '0');
}

export const pick = (num: number, arr: any[]) => {
  return arr[num % arr.length];
};

export function clamp(num: number, min: number, max: number) {
  return num < min ? min : num > max ? max : num;
}

export function hex2RGB(color: string, min: number = 0, max: number = 255) {
  const c = color.replace(/^#/, '');
  const diff = max - min;

  const normalize = (num: number) => {
    return Math.floor((num / 255) * diff + min);
  };

  const r = normalize(parseInt(c.substring(0, 2), 16));
  const g = normalize(parseInt(c.substring(2, 4), 16));
  const b = normalize(parseInt(c.substring(4, 6), 16));

  return { r, g, b };
}

export function rgb2Hex(r: number, g: number, b: number, prefix = '') {
  const toHex = (n: number) => n.toString(16).padStart(2, '0');

  return `${prefix}${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export function getPastel(color: string, factor: number = 0.5, prefix = '') {
  let { r, g, b } = hex2RGB(color);

  r = Math.floor((r + 255 * factor) / (1 + factor));
  g = Math.floor((g + 255 * factor) / (1 + factor));
  b = Math.floor((b + 255 * factor) / (1 + factor));

  return rgb2Hex(r, g, b, prefix);
}

export function getColor(seed: string, min: number = 0, max: number = 255) {
  const color = hex6(seed);
  const { r, g, b } = hex2RGB(color, min, max);

  return rgb2Hex(r, g, b);
}

export function getThemeColors(
  theme: string,
  accentColor: AccentColor = DEFAULT_ACCENT_COLOR,
  baseColor: BaseColor = DEFAULT_BASE_COLOR,
) {
  const mode = theme === 'dark' ? 'dark' : 'light';
  const base = BASE_COLOR_PALETTES[resolveBaseColor(baseColor)][mode];
  const resolvedAccent = resolveAccentColor(accentColor);
  const primary = resolvedAccent === 'neutral' ? base.primary : ACCENT_COLOR_HEX[resolvedAccent];
  const { text, line, fill } = base;
  const primaryColor = colord(primary);

  return {
    colors: {
      theme: {
        primary,
        text,
        line,
        fill,
      },
      chart: {
        text,
        line,
        views: {
          hoverBackgroundColor: primaryColor.alpha(0.7).toRgbString(),
          backgroundColor: primaryColor.alpha(0.4).toRgbString(),
          borderColor: primaryColor.alpha(0.7).toRgbString(),
          hoverBorderColor: primaryColor.toRgbString(),
        },
        visitors: {
          hoverBackgroundColor: primaryColor.alpha(0.9).toRgbString(),
          backgroundColor: primaryColor.alpha(0.6).toRgbString(),
          borderColor: primaryColor.alpha(0.9).toRgbString(),
          hoverBorderColor: primaryColor.toRgbString(),
        },
      },
      map: {
        baseColor: primary,
        fillColor: fill,
        strokeColor: primary,
        hoverColor: primary,
      },
    },
  };
}
