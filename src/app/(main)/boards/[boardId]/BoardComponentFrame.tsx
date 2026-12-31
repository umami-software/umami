import { Column, Heading, Row, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { Panel } from '@/components/common/Panel';
import type { BoardEntityType } from '@/lib/boards';
import { BoardEntityBadge } from '../BoardEntityBadge';
import { getComponentDefinition } from '../boardComponentRegistry';

export interface BoardEntityBadgeData {
  type: BoardEntityType;
  name: string;
  domain?: string;
}

export function BoardColumnHeader({
  title,
  titleColor,
  description,
  entityBadge,
  entityHref,
}: {
  title?: string;
  titleColor?: 'muted';
  description?: string;
  entityBadge?: BoardEntityBadgeData | null;
  entityHref?: string;
}) {
  const hasTitleRow = Boolean(title || entityBadge);

  if (!hasTitleRow && !description) {
    return null;
  }

  return (
    <Column gap="1" minWidth="0">
      {hasTitleRow && (
        <Row
          alignItems="center"
          justifyContent={title ? 'space-between' : 'flex-end'}
          gap="3"
          minWidth="0"
          style={{ minHeight: 24 }}
        >
          {title && (
            <Heading size="base" color={titleColor}>
              {title}
            </Heading>
          )}
          {entityBadge && <BoardEntityBadge {...entityBadge} href={entityHref} />}
        </Row>
      )}
      {description && (
        <Text size="sm" color="muted">
          {description}
        </Text>
      )}
    </Column>
  );
}

export function BoardComponentSurface({ type, children }: { type?: string; children: ReactNode }) {
  const surface = (type ? getComponentDefinition(type)?.surface : undefined) ?? 'panel';

  if (surface === 'none') {
    return (
      <Column width="100%" flexGrow={1} style={{ minWidth: 0, minHeight: 0 }}>
        {children}
      </Column>
    );
  }

  if (surface === 'panel-flush') {
    return (
      <Panel
        paddingX="0"
        paddingY="0"
        width="100%"
        flexGrow={1}
        overflow="hidden"
        style={{ minWidth: 0, minHeight: 0 }}
      >
        {children}
      </Panel>
    );
  }

  return (
    <Panel width="100%" flexGrow={1} style={{ minWidth: 0, minHeight: 0 }}>
      {children}
    </Panel>
  );
}
