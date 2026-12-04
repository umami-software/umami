import { Loading, Row } from '@umami/react-zen';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import { useLink, useMessages, useNavigation } from '@/components/hooks';
import { useTrackingUrl } from '@/components/hooks/useTrackingUrl';
import { Edit, ExternalLink, Link } from '@/components/icons';

export function LinkHeader({ showActions = true }: { showActions?: boolean }) {
  const link = useLink();

  return (
    <PageHeader title={link.name} description={link.url} icon={<Link />}>
      {showActions && link.id && (
        <LinkHeaderActions linkId={link.id} slug={link.slug} teamId={link.teamId} />
      )}
    </PageHeader>
  );
}

function LinkHeaderActions({
  linkId,
  slug,
  teamId,
}: {
  linkId: string;
  slug: string;
  teamId?: string | null;
}) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const { getSlugUrl, isLoading, error } = useTrackingUrl('link', teamId);
  const linkUrl = getSlugUrl(slug);

  return (
    <Row alignItems="center" gap="3">
      <LinkButton href={renderUrl(`/links/${linkId}/edit`, false)}>
        <IconLabel icon={<Edit />} label={t(labels.edit)} />
      </LinkButton>
      {isLoading && <Loading placement="inline" />}
      {error && <ErrorMessage />}
      {linkUrl && (
        <LinkButton href={linkUrl} target="_blank" prefetch={false} asAnchor>
          <IconLabel icon={<ExternalLink />} label={t(labels.view)} />
        </LinkButton>
      )}
    </Row>
  );
}
