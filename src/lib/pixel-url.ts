export const PIXEL_URL_MAX_LENGTH = 500;

export function normalizePixelUrl(value: string | null): string | null {
  return value?.trim().replace(/\/+$/, '') || null;
}

export function isValidPixelUrl(value: string): boolean {
  const base = value.trim();

  if (!base) return true;
  if (
    base.length > PIXEL_URL_MAX_LENGTH ||
    /[?#\\\s]/.test(base) ||
    Array.from(base).some(
      character => character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
    )
  ) {
    return false;
  }

  try {
    const url = new URL(base);
    const authority = base.match(/^https?:\/\/([^/]+)/i)?.[1];

    return (
      !!authority &&
      !authority.includes('@') &&
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
