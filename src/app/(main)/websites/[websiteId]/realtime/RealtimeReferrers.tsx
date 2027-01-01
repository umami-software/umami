import { Column, cn, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { firstBy } from 'thenby';
import { Empty } from '@/components/common/Empty';
import { Favicon } from '@/components/common/Favicon';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { TEXT_LINK_CLASS } from '@/components/common/TextLink';
import linkStyles from '@/components/common/TextLink.module.css';
import { useMessages, useMobile } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { percentFilter } from '@/lib/filters';
import { decodePunycodeDomain, formatLongNumber } from '@/lib/format';
import type { RealtimeData } from '@/lib/types';

const LIMIT = 15;
const DEFAULT_LOADING_ROWS = 6;

interface RealtimeReferrerRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

export function RealtimeReferrers({
  data,
  loading = false,
}: {
  data?: RealtimeData;
  loading?: boolean;
}) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();

  const rows = useMemo<RealtimeReferrerRow[]>(() => {
    const referrers = data?.referrers || {};

    return percentFilter(
      Object.keys(referrers)
        .map(key => ({ x: key, y: referrers[key] }))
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
        <DataColumn id="label" label={t(labels.referrer)} width="minmax(0, 1fr)">
          {(row: RealtimeReferrerRow) => {
            const domain = decodePunycodeDomain(row.label);
            const href = /^https?:\/\//i.test(row.label) ? row.label : `https://${row.label}`;

            return (
              <Row alignItems="center" gap="2" overflow="hidden" minWidth="0">
                <Favicon domain={row.label} />
                <a
                  href={href}
                  target="_blank"
                  rel="noreferrer noopener"
                  className={cn(linkStyles.inline, TEXT_LINK_CLASS)}
                >
                  <Text truncate title={domain}>
                    {domain}
                  </Text>
                </a>
              </Row>
            );
          }}
        </DataColumn>
        <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
          {(row: RealtimeReferrerRow) => (
            <PercentageProgress value={row.percent} showBar={!isPhone} />
          )}
        </DataColumn>
        <DataColumn id="count" label={t(labels.views)} align="end" width="88px">
          {(row: RealtimeReferrerRow) => (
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
