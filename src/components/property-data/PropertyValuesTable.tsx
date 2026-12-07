import { DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { PercentageBar, PercentageText } from '@/components/common/PercentageBar';
import { useLoadingRows, useMessages } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';

export interface PropertyValueRow {
  label: string;
  count: number;
  percent: number;
}

/** Each property value's count and share of the total. */
export function PropertyValuesTable({
  title,
  data,
  loading,
}: {
  title: string;
  data?: PropertyValueRow[];
  loading?: boolean;
}) {
  const { t, labels } = useMessages();
  const rows = useMemo(() => (data ?? []).map(row => ({ ...row, id: row.label })), [data]);
  const loadingRows = useLoadingRows(rows.length, !!loading, 6);

  return (
    <DataTable
      data={rows}
      loading={loading}
      // As many as the table last showed, so its height holds while it loads.
      loadingRows={loadingRows}
      emptyState={<Empty />}
      aria-busy={loading}
    >
      <DataColumn id="label" label={title} width="minmax(160px, 2fr)">
        {(row: PropertyValueRow) => (
          <Row overflow="hidden" minWidth="0">
            <Text truncate title={row.label}>
              {row.label}
            </Text>
          </Row>
        )}
      </DataColumn>
      <DataColumn id="count" label={t(labels.count)} align="end" width="minmax(160px, 1fr)">
        {(row: PropertyValueRow) => (
          <PercentageBar value={row.percent}>{formatLongNumber(row.count)}</PercentageBar>
        )}
      </DataColumn>
      <DataColumn id="percent" width="80px">
        {(row: PropertyValueRow) => <PercentageText value={row.percent} />}
      </DataColumn>
    </DataTable>
  );
}
