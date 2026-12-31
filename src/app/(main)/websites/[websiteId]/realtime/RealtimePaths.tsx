import { Column, cn, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { firstBy } from 'thenby';
import { Empty } from '@/components/common/Empty';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { TEXT_LINK_CLASS } from '@/components/common/TextLink';
import linkStyles from '@/components/common/TextLink.module.css';
import { useMessages, useMobile, useWebsite } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { percentFilter } from '@/lib/filters';
import { formatLongNumber } from '@/lib/format';
import type { RealtimeData } from '@/lib/types';

const LIMIT = 15;
const DEFAULT_LOADING_ROWS = 6;

interface RealtimePathRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

function getPathHref(path: string, domain?: string | null) {
  if (!path.startsWith('/')) {
    return /^https?:\/\//i.test(path) ? path : `//${path}`;
  }
  if (!domain) {
    return path;
  }
  if (/^https?:\/\//i.test(domain)) {
    return `${domain.replace(/\/+$/, '')}${path}`;
  }
  return `//${domain}${path}`;
}

export function RealtimePaths({
  data,
  loading = false,
}: {
  data?: RealtimeData;
  loading?: boolean;
}) {
  const website = useWebsite();
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();

  const rows = useMemo<RealtimePathRow[]>(() => {
    const urls = data?.urls || {};

    return percentFilter(
      Object.keys(urls)
        .map(key => ({ x: key, y: urls[key] }))
        .sort(firstBy('y', -1))
        .slice(0, LIMIT),
    ).map(({ x, y, z }, index) => ({
      id: `${x}-${index}`,
      label: x,
      count: y,
      percent: z,
    }));
  }, [data]);

  return (
    <Column flexGrow="1" className={tableStyles.container}>
      <DataTable
        data={rows}
        loading={loading}
        loadingRows={DEFAULT_LOADING_ROWS}
        emptyState={<Empty />}
        aria-busy={loading}
        className={tableStyles.table}
      >
        <DataColumn id="label" label={t(labels.path)} width="minmax(0, 1fr)">
          {(row: RealtimePathRow) => (
            <Row overflow="hidden" minWidth="0">
              <a
                href={getPathHref(row.label, website?.domain)}
                target="_blank"
                rel="noreferrer noopener"
                className={cn(linkStyles.inline, TEXT_LINK_CLASS)}
              >
                <Text truncate title={row.label}>
                  {row.label}
                </Text>
              </a>
            </Row>
          )}
        </DataColumn>
        <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
          {(row: RealtimePathRow) => <PercentageProgress value={row.percent} showBar={!isPhone} />}
        </DataColumn>
        <DataColumn id="count" label={t(labels.views)} align="end" width="88px">
          {(row: RealtimePathRow) => (
            <Row
              alignItems="center"
              justifyContent="flex-end"
              border="left"
              borderColor="input"
              paddingLeft="3"
              width="100%"
            >
              <Text weight="bold" className={tableStyles.number} title={String(row.count)}>
                {formatLongNumber(row.count)}
              </Text>
            </Row>
          )}
        </DataColumn>
      </DataTable>
    </Column>
  );
}
