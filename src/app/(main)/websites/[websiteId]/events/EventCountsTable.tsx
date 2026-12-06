import { DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { useLoadingRows, useMessages, useWebsiteMetricsQuery } from '@/components/hooks';
import { MetricLabel } from '@/components/metrics/MetricLabel';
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
  const loadingRows = useLoadingRows(rows.length, isPending, 10);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <DataTable
      data={rows}
      loading={isPending}
      // As many as the table last showed, so its height holds while it loads.
      loadingRows={loadingRows}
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
      <DataColumn id="percent" align="end" width="minmax(0, 136px)">
        {(row: EventRow) => <PercentageProgress value={row.percent} />}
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
            <Text weight="bold" className="tabular-nums" title={String(row.count)}>
              {formatLongNumber(row.count)}
            </Text>
          </Row>
        )}
      </DataColumn>
    </DataTable>
  );
}
