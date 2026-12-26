import { Box, Column, Text } from '@umami/react-zen';
import type { BoardComponentConfig } from '@/lib/types';
import { getComponentDefinition } from '../boardComponentRegistry';
import { BoardColumnHeader, BoardComponentSurface } from './BoardComponentFrame';
import * as previews from './boardPreviews';

export function BoardComponentPreview({
  config,
  title,
  description,
  entityType,
  reportLabel,
  fallbackTitle,
}: {
  config: BoardComponentConfig;
  title?: string;
  description?: string;
  entityType?: string;
  reportLabel?: string;
  fallbackTitle?: string;
}) {
  const definition = getComponentDefinition(config.type);
  // biome-ignore lint/performance/noDynamicNamespaceImportAccess: The picker needs every preview. Only this editor imports them at runtime.
  const Preview = definition && previews[definition.preview];
  const displayTitle = title?.trim() || fallbackTitle;

  return (
    <Column padding="4" gap="2" width="100%" style={{ minWidth: 0 }}>
      <BoardColumnHeader
        title={displayTitle}
        titleColor={title?.trim() ? undefined : 'muted'}
        description={description?.trim() ? description : undefined}
      />
      <Box width="100%" style={{ minWidth: 0 }}>
        <BoardComponentSurface type={config.type}>
          {Preview ? (
            <Preview props={config.props ?? {}} entityType={entityType} reportLabel={reportLabel} />
          ) : (
            <Column alignItems="center" justifyContent="center" paddingY="8">
              <Text color="muted">Preview unavailable</Text>
            </Column>
          )}
        </BoardComponentSurface>
      </Box>
    </Column>
  );
}
