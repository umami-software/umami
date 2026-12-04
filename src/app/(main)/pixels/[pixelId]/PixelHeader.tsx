import { Loading, Row } from '@umami/react-zen';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { IconLabel } from '@/components/common/IconLabel';
import { LinkButton } from '@/components/common/LinkButton';
import { PageHeader } from '@/components/common/PageHeader';
import { useMessages, useNavigation, usePixel } from '@/components/hooks';
import { usePixelUrl } from '@/components/hooks/usePixelUrl';
import { Edit, ExternalLink, Grid2x2 } from '@/components/icons';

export function PixelHeader({ showActions = true }: { showActions?: boolean }) {
  const pixel = usePixel();

  return (
    <PageHeader title={pixel.name} icon={<Grid2x2 />}>
      {showActions && pixel.id && (
        <PixelHeaderActions pixelId={pixel.id} slug={pixel.slug} teamId={pixel.teamId} />
      )}
    </PageHeader>
  );
}

function PixelHeaderActions({
  pixelId,
  slug,
  teamId,
}: {
  pixelId: string;
  slug: string;
  teamId?: string | null;
}) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();
  const { getPixelUrl, isLoading, error } = usePixelUrl(teamId);
  const pixelUrl = getPixelUrl(slug);

  return (
    <Row alignItems="center" gap="3">
      <LinkButton href={renderUrl(`/pixels/${pixelId}/edit`, false)}>
        <IconLabel icon={<Edit />} label={t(labels.edit)} />
      </LinkButton>
      {isLoading && <Loading placement="inline" />}
      {error && <ErrorMessage />}
      {pixelUrl && (
        <LinkButton href={pixelUrl} target="_blank" prefetch={false} asAnchor>
          <IconLabel icon={<ExternalLink />} label={t(labels.view)} />
        </LinkButton>
      )}
    </Row>
  );
}
