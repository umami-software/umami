export const PUBLIC_URL_MAX_LENGTH = 500;

export function normalizePublicUrl(value: string | null): string | null {
  return value?.trim().replace(/\/+$/, '') || null;
}

export function isValidPublicUrl(value: string, basePath = ''): boolean {
  const base = value.trim();

  if (!base) return true;
  if (
    base.length > PUBLIC_URL_MAX_LENGTH ||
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
      !url.password &&
      url.pathname.replace(/\/+$/, '') === basePath.replace(/\/+$/, '')
    );
  } catch {
    return false;
  }
}

export function isValidTrackingUrl(value: string): boolean {
  if (!value.trim()) return true;

  try {
    const url = new URL(value.trim());
    return isValidPublicUrl(value, url.pathname);
  } catch {
    return false;
  }
}

export interface PublicUrlOptions {
  publicUrl?: string | null;
  origin: string;
  basePath?: string;
  cloudMode?: boolean;
  cloudUrl?: string;
  trackerScriptName?: string;
}

export function getPublicBaseUrl({
  publicUrl,
  origin,
  basePath = '',
  cloudMode,
  cloudUrl,
}: PublicUrlOptions) {
  return normalizePublicUrl(publicUrl || '') || `${cloudMode ? cloudUrl : origin}${basePath}`;
}

function parseHttpUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

export function getPublicScriptUrls(options: PublicUrlOptions) {
  const { publicUrl, cloudMode, cloudUrl, trackerScriptName } = options;
  const normalizedPublicUrl = normalizePublicUrl(publicUrl || '');
  const baseUrl = !normalizedPublicUrl && cloudMode ? cloudUrl : getPublicBaseUrl(options);
  const scriptName = trackerScriptName?.split(',')[0]?.trim() || 'script.js';
  const absoluteScriptUrl = parseHttpUrl(scriptName);

  // An absolute tracker URL may point outside this Umami instance. Its path is
  // not necessarily served here, so a team alias uses the canonical script.
  if (normalizedPublicUrl) {
    return {
      trackerUrl: `${baseUrl}/${absoluteScriptUrl ? 'script.js' : scriptName.replace(/^\/+/, '')}`,
      recorderUrl: `${baseUrl}/recorder.js`,
    };
  }

  return {
    trackerUrl: absoluteScriptUrl ? scriptName : `${baseUrl}/${scriptName.replace(/^\/+/, '')}`,
    // Align the recorder with an externally hosted tracker, as proposed in
    // umami-software/umami#4772, while preserving Cloud's existing recorder URL.
    recorderUrl: cloudMode
      ? `${cloudUrl}/recorder.js`
      : absoluteScriptUrl
        ? new URL('recorder.js', absoluteScriptUrl).toString()
        : `${baseUrl}/recorder.js`,
  };
}
