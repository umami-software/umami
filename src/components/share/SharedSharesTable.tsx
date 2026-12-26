import {
  Button,
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Row,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import type { ReactNode } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { Empty } from '@/components/common/Empty';
import { TEXT_LINK_CLASS } from '@/components/common/TextLink';
import { useConfig, useMessages, useMobile } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';

export interface ShareRow {
  id: string;
  name: string;
  slug: string;
}

export interface SharedSharesTableProps
  extends Omit<DataTableProps<ShareRow>, 'data' | 'children'> {
  data?: ShareRow[];
  renderActions: (row: ShareRow) => ReactNode;
}

export function SharedSharesTable({
  data = [],
  renderActions,
  emptyState,
  displayMode,
  ...props
}: SharedSharesTableProps) {
  const { t, labels } = useMessages();
  const { cloudMode } = useConfig();
  const { isMobile } = useMobile();

  const getUrl = (slug: string) => {
    if (cloudMode) {
      return `${process.env.cloudUrl}/share/${slug}`;
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    return `${origin}${process.env.basePath || ''}/share/${slug}`;
  };

  return (
    <DataTable
      {...props}
      data={data}
      displayMode={displayMode ?? (isMobile ? 'cards' : 'table')}
      emptyState={emptyState ?? <Empty />}
    >
      <DataColumn
        id="name"
        label={t(labels.name)}
        width="minmax(140px, 1fr)"
        style={{ minWidth: 0 }}
      >
        {(row: ShareRow) => (
          <Text truncate title={row.name} style={{ maxWidth: '100%' }}>
            {row.name}
          </Text>
        )}
      </DataColumn>
      <DataColumn
        id="url"
        label={t(labels.shareUrl)}
        width="minmax(0, 2fr)"
        style={{ minWidth: 0 }}
      >
        {(row: ShareRow) => {
          const url = getUrl(row.slug);

          return <ShareUrlCell url={url} value={url} />;
        }}
      </DataColumn>
      <DataColumn id="action" label=" " align="end" width="96px">
        {(row: ShareRow) => <Row justifyContent="flex-end">{renderActions(row)}</Row>}
      </DataColumn>
    </DataTable>
  );
}

function ShareUrlCell({ url, value }: { url: string; value: string }) {
  return (
    <Row alignItems="center" minWidth="0" width="100%">
      <Text title={url} truncate style={{ minWidth: 0, flex: 1 }}>
        <a href={url} target="_blank" rel="noreferrer" className={TEXT_LINK_CLASS}>
          {value}
        </a>
      </Text>
      <Row style={{ flexShrink: 0 }}>
        <Tooltip>
          <TooltipTrigger
            delay={0}
            render={
              <Button
                variant="ghost"
                nativeButton={false}
                render={<a href={url} target="_blank" rel="noreferrer" />}
                aria-label="Open URL"
              />
            }
          >
            <Icon size="sm">
              <ExternalLink />
            </Icon>
          </TooltipTrigger>
          <TooltipContent>Open URL</TooltipContent>
        </Tooltip>
        <CopyButton value={url} label="Copy URL" />
      </Row>
    </Row>
  );
}
