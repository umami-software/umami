import { DataColumn, DataTable, Row } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { PercentageBar, PercentageText } from '@/components/common/PercentageBar';
import { useMessages, useWebsiteMetricsQuery } from '@/components/hooks';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { percentFilter } from '@/lib/filters';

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
      <DataColumn id="count" label={t(labels.count)} align="end" width="minmax(160px, 1fr)">
        {(row: EventRow) => (
          <PercentageBar value={row.percent}>{row.count.toLocaleString()}</PercentageBar>
        )}
      </DataColumn>
      <DataColumn id="percent" width="80px">
        {(row: EventRow) => <PercentageText value={row.percent} />}
      </DataColumn>
    </DataTable>
  );
}
