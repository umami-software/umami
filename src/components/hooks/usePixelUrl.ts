import { useTeamQuery } from './queries/useTeamQuery';
import { useSlug } from './useSlug';

export function usePixelUrl(teamId?: string | null) {
  const { hostUrl: defaultUrl } = useSlug('pixel');
  const { data, error } = useTeamQuery(teamId || '', { placeholderData: undefined });
  const team = data?.id === teamId ? data : undefined;
  const hostUrl = teamId ? (team ? team.pixelsUrl || defaultUrl : undefined) : defaultUrl;

  return {
    hostUrl,
    getPixelUrl: (slug: string) => (hostUrl ? `${hostUrl}/${slug}` : undefined),
    isLoading: !!teamId && !team && !error,
    error: teamId && !team ? error : null,
  };
}
