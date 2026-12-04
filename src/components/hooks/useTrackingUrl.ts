import { usePublicUrl } from './usePublicUrl';
import { useSlug } from './useSlug';

export function useTrackingUrl(type: 'link' | 'pixel', teamId?: string | null) {
  const { hostUrl: defaultUrl } = useSlug(type);
  const { publicUrl, getUrl, isLoading, error } = usePublicUrl(teamId);
  const hostUrl =
    isLoading || error ? undefined : publicUrl ? getUrl(type === 'link' ? 'q' : 'p') : defaultUrl;

  return {
    hostUrl,
    getSlugUrl: (slug: string) => (hostUrl ? `${hostUrl}/${slug}` : undefined),
    isLoading,
    error,
  };
}
