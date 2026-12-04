import { WebsiteScriptCode } from './WebsiteScriptCode';

export function WebsiteTrackingCode({
  websiteId,
  teamId,
  hostUrl,
  showHeader = true,
}: {
  websiteId: string;
  teamId?: string | null;
  hostUrl?: string;
  showHeader?: boolean;
}) {
  return (
    <WebsiteScriptCode
      type="tracker"
      websiteId={websiteId}
      teamId={teamId}
      hostUrl={hostUrl}
      showHeader={showHeader}
    />
  );
}
