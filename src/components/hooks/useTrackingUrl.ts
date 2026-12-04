import { usePublicUrl } from './usePublicUrl';
import { useSlug } from './useSlug';

export function useTrackingUrl(type: 'link' | 'pixel', teamId?: string | null) {
  const { hostUrl: defaultUrl } = useSlug(type);
  const { publicUrl, linksUrl, pixelsUrl, getUrl, isLoading, error } = usePublicUrl(teamId);
  const featureUrl = type === 'link' ? linksUrl : pixelsUrl;
  const hostUrl =
    isLoading || error
      ? undefined
      : featureUrl || (publicUrl ? getUrl(type === 'link' ? 'q' : 'p') : defaultUrl);

  return {
    hostUrl,
    getSlugUrl: (slug: string) => (hostUrl ? `${hostUrl}/${slug}` : undefined),
    isLoading,
    error,
  };
}
