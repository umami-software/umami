import { Icon } from '@umami/react-zen';
import { LinkButton } from '@/components/common/LinkButton';
import { useMessages, useNavigation } from '@/components/hooks';
import { Edit } from '@/components/icons';

export function PixelEditButton({ pixelId }: { pixelId: string }) {
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <LinkButton
      href={renderUrl(`/pixels/${pixelId}/edit`, false)}
      aria-label={t(labels.edit)}
      tooltip={t(labels.edit)}
      variant="ghost"
    >
      <Icon>
        <Edit />
      </Icon>
    </LinkButton>
  );
}
