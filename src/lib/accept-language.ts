const LANGUAGE_TAG_REGEX = /^[a-z]{2,8}(-[a-z0-9]{1,8})*$/i;

/** Returns the preferred language tag of an Accept-Language header, ignoring wildcards. */
export function getPreferredLanguage(header?: string | null): string | undefined {
  if (!header) return undefined;

  return header
    .split(',')
    .map(entry => {
      const [tag, ...params] = entry.split(';').map(part => part.trim());
      const quality = params.find(param => param.startsWith('q='));

      return { tag, quality: quality ? Number(quality.slice(2)) : 1 };
    })
    .filter(({ tag, quality }) => quality > 0 && LANGUAGE_TAG_REGEX.test(tag))
    .sort((a, b) => b.quality - a.quality)[0]?.tag;
}
