import { DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { useMessages, useMobile, useWebsiteMetricsQuery } from '@/components/hooks';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { percentFilter } from '@/lib/filters';
import { formatLongNumber } from '@/lib/format';

interface EventRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

/** Each event's count and share of the table total, with the name linking to a filter. */
export function EventCountsTable({ websiteId, limit }: { websiteId: string; limit?: number }) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { data, isLoading, isFetching, error } = useWebsiteMetricsQuery(websiteId, {
    type: 'event',
    limit,
  });
  const isPending = isLoading || isFetching;

  const rows: EventRow[] = useMemo(
    () =>
      percentFilter(data as any[]).map(({ x, y, z }) => ({
        id: x,
        label: x,
        count: y,
        percent: z,
      })),
    [data],
  );

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <DataTable
      data={rows}
      loading={isPending}
      loadingRows={10}
      emptyState={<Empty />}
      aria-busy={isPending}
    >
      <DataColumn id="label" label={t(labels.event)} width="minmax(96px, 2fr)">
        {(row: EventRow) => (
          <Row overflow="hidden">
            <MetricLabel type="event" data={row} />
          </Row>
        )}
      </DataColumn>
      <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
        {(row: EventRow) => <PercentageProgress value={row.percent} showBar={!isPhone} />}
      </DataColumn>
      {/* A fixed width keeps the separator lined up, since each row is its own grid. */}
      <DataColumn id="count" label={t(labels.count)} align="end" width="96px">
        {(row: EventRow) => (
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
  );
}
