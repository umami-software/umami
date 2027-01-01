import { Column, Text } from '@umami/react-zen';
import { memo } from 'react';
import { useMessages } from '@/components/hooks';
import { BOARD_ENTITY_TYPES } from '@/lib/boards';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition, getComponentProps } from '../boardComponentRegistry';

function BoardComponentRendererComponent({
  config,
  websiteId,
  entityType,
  isPreview,
}: {
  config: BoardComponentConfig;
  websiteId?: string;
  entityType?: string;
  isPreview?: boolean;
}) {
  const { t, labels } = useMessages();
  const definition = getComponentDefinition(config.type);

  if (!definition) {
    return (
      <Column alignItems="center" justifyContent="center" width="100%" height="100%">
        <Text color="muted">Unknown component: {config.type}</Text>
      </Column>
    );
  }

  const Component =
    (entityType && definition.componentByEntityType?.[entityType]) || definition.component;

  if (!websiteId && definition.entities !== 'none') {
    const emptyLabel =
      entityType === BOARD_ENTITY_TYPES.pixel
        ? t(labels.selectPixel)
        : entityType === BOARD_ENTITY_TYPES.link
          ? t(labels.selectLink)
          : t(labels.selectWebsite);

    return (
      <Column alignItems="center" justifyContent="center" width="100%" height="100%">
        <Text color="muted">{emptyLabel}</Text>
      </Column>
    );
  }

  return (
    <Component
      {...(websiteId ? { websiteId } : {})}
      {...(isPreview ? { isPreview } : {})}
      {...getComponentProps(definition, config.props)}
    />
  );
}

export const BoardComponentRenderer = memo(
  BoardComponentRendererComponent,
  (prevProps, nextProps) =>
    prevProps.websiteId === nextProps.websiteId &&
    prevProps.entityType === nextProps.entityType &&
    prevProps.isPreview === nextProps.isPreview &&
    prevProps.config === nextProps.config,
);

BoardComponentRenderer.displayName = 'BoardComponentRenderer';
