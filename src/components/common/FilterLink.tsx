import { Icon, Row, Text } from '@umami/react-zen';
import type { HTMLAttributes, ReactNode } from 'react';
import Link from '@/components/common/Link';
import { useMessages, useNavigation } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';
import { filterLink } from '@/lib/filter-set';

export interface FilterLinkProps extends HTMLAttributes<HTMLDivElement> {
  type: string;
  value: string;
  label?: string;
  icon?: ReactNode;
  externalUrl?: string;
  wrapEmptyLabel?: boolean;
}

export function FilterLink({
  type,
  value,
  label,
  externalUrl,
  icon,
  wrapEmptyLabel = true,
}: FilterLinkProps) {
  const { t, labels } = useMessages();
  const { updateParams, query } = useNavigation();
  const { active, selected, params } = filterLink(query, type, value);

  return (
    <Row
      alignItems="center"
      gap
      color={active && !selected ? 'muted' : undefined}
      className="group"
    >
      {icon}
      {!value && (
        <Text weight={active && selected ? 'bold' : undefined}>
          {wrapEmptyLabel ? `(${label || t(labels.unknown)})` : label || t(labels.unknown)}
        </Text>
      )}
      {value && (
        <Text title={label || value} truncate weight={active && selected ? 'bold' : undefined}>
          <Link href={updateParams(params)} replace>
            {label || value}
          </Link>
        </Text>
      )}
      {externalUrl && (
        <a
          href={externalUrl}
          target="_blank"
          rel="noreferrer noopener"
          aria-label="Open URL"
          className="shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100"
        >
          <Icon color="muted">
            <ExternalLink />
          </Icon>
        </a>
      )}
    </Row>
  );
}
