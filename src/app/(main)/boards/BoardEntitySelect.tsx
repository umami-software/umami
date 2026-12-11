import { Box } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';
import { BOARD_ENTITY_TYPES, type BoardEntityType } from '@/lib/boards';

export function BoardEntitySelect({
  entityType,
  entityId,
  teamId,
  width = '240px',
  onChange,
}: {
  entityType: BoardEntityType;
  entityId?: string;
  teamId?: string;
  width?: string;
  onChange?: (entityId: string) => void;
}) {
  const { t, labels } = useMessages();

  if (entityType === BOARD_ENTITY_TYPES.pixel) {
    return (
      <Box style={{ width, maxWidth: '100%' }}>
        <PixelSelect
          pixelId={entityId}
          teamId={teamId}
          placeholder={t(labels.selectPixel)}
          buttonProps={{ style: { width: '100%', minHeight: 36 } }}
          onChange={value => onChange?.(value)}
        />
      </Box>
    );
  }

  if (entityType === BOARD_ENTITY_TYPES.link) {
    return (
      <Box style={{ width, maxWidth: '100%' }}>
        <LinkSelect
          linkId={entityId}
          teamId={teamId}
          placeholder={t(labels.selectLink)}
          buttonProps={{ style: { width: '100%', minHeight: 36 } }}
          onChange={value => onChange?.(value)}
        />
      </Box>
    );
  }

  return (
    <Box border borderRadius backgroundColor="card" style={{ width, maxWidth: '100%' }}>
      <WebsiteSelect
        websiteId={entityId}
        teamId={teamId}
        placeholder={t(labels.selectWebsite)}
        buttonProps={{ style: { width: '100%', minHeight: 34 } }}
        onChange={value => onChange?.(value)}
      />
    </Box>
  );
}
