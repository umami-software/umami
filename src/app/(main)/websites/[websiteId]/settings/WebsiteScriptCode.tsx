import { Column, Label, Loading, Text, TextField } from '@umami/react-zen';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useMessages, useShare, useWebsite } from '@/components/hooks';
import { useWebsiteQuery } from '@/components/hooks/queries/useWebsiteQuery';
import { usePublicUrl } from '@/components/hooks/usePublicUrl';

export function WebsiteScriptCode({
  websiteId,
  type,
  teamId,
  hostUrl,
  showHeader = true,
}: {
  websiteId: string;
  type: 'tracker' | 'recorder';
  teamId?: string | null;
  hostUrl?: string;
  showHeader?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const contextWebsite = useWebsite();
  const share = useShare();
  const matchingWebsite = contextWebsite?.id === websiteId ? contextWebsite : undefined;
  const needsWebsite = !share && !matchingWebsite && teamId === undefined;
  const {
    data,
    isLoading: isWebsiteLoading,
    error: websiteError,
  } = useWebsiteQuery(websiteId, {
    enabled: needsWebsite,
    placeholderData: undefined,
  });
  const website = matchingWebsite || (data?.id === websiteId ? data : undefined);
  const ownerTeamId = share ? null : website ? website.teamId : teamId;
  const { publicUrl, baseUrl, trackerUrl, recorderUrl, isLoading, error } = usePublicUrl(
    ownerTeamId,
    {
      hostUrl,
    },
  );
  const url = type === 'tracker' ? trackerUrl : recorderUrl;
  const label = type === 'tracker' ? labels.trackingCode : labels.recorderCode;

  if ((needsWebsite && isWebsiteLoading) || isLoading) {
    return <Loading placement="inline" />;
  }

  if ((needsWebsite && (websiteError || !website)) || error || !url) {
    return <ErrorMessage />;
  }

  const hostAttribute = publicUrl ? ` data-host-url="${baseUrl}"` : '';
  const code = `<script defer src="${url}" data-website-id="${websiteId}"${hostAttribute}></script>`;

  return (
    <Column gap>
      {showHeader && <Label>{t(label)}</Label>}
      <Text color="muted">{t(messages.trackingCode)}</Text>
      <TextField
        aria-label={t(label)}
        value={code}
        isReadOnly
        allowCopy
        asTextArea
        resize="none"
        className="code-textarea"
      />
    </Column>
  );
}
