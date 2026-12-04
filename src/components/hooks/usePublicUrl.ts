import { getPublicBaseUrl, getPublicScriptUrls } from '@/lib/public-url';
import { useShare } from './context/useShare';
import { useTeamQuery } from './queries/useTeamQuery';
import { useConfig } from './useConfig';

export function usePublicUrl(teamId?: string | null, options?: { hostUrl?: string }) {
  const config = useConfig();
  const share = useShare();
  const lookupTeamId = share ? undefined : teamId;
  const { data, error } = useTeamQuery(lookupTeamId || '', { placeholderData: undefined });
  const team = data?.id === lookupTeamId ? data : undefined;
  const isReady = !lookupTeamId || !!team;
  const publicUrl = team?.publicUrl || null;
  const urlOptions = {
    publicUrl,
    origin: options?.hostUrl || globalThis.location?.origin || '',
    basePath: process.env.basePath || '',
    cloudMode: config?.cloudMode,
    cloudUrl: process.env.cloudUrl,
    trackerScriptName: config?.trackerScriptName,
  };
  const baseUrl = isReady ? getPublicBaseUrl(urlOptions) : undefined;
  const scripts = isReady ? getPublicScriptUrls(urlOptions) : undefined;

  const getUrl = (path: string) => (baseUrl ? `${baseUrl}/${path.replace(/^\/+/, '')}` : undefined);

  return {
    publicUrl,
    linksUrl: team?.linksUrl || null,
    pixelsUrl: team?.pixelsUrl || null,
    baseUrl,
    trackerUrl: scripts?.trackerUrl,
    recorderUrl: scripts?.recorderUrl,
    getUrl,
    getShareUrl: (slug: string) => getUrl(`share/${slug}`),
    isLoading: !!lookupTeamId && !team && !error,
    error: lookupTeamId && !team ? error : null,
  };
}
