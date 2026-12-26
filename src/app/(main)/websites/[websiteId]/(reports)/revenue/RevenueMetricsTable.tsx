import { Column, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { PercentageProgress } from '@/components/common/PercentageBar';
import {
  type RevenueMetricType,
  useLoadingRows,
  useMessages,
  useMobile,
  useRevenueMetricsQuery,
} from '@/components/hooks';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { formatLongCurrency } from '@/lib/format';

const MAX_ROWS = 10;

interface RevenueMetricRow {
  id: string;
  label: string;
  country?: string;
  count: number;
  percent: number;
}

export interface RevenueMetricsTableProps {
  websiteId: string;
  currency: string;
  type: RevenueMetricType;
  title: string;
  totalRevenue?: number;
  enabled?: boolean;
}

export function RevenueMetricsTable({
  websiteId,
  currency,
  type,
  title,
  totalRevenue = 0,
  enabled = true,
}: RevenueMetricsTableProps) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { data, isLoading, isFetching, error } = useRevenueMetricsQuery(
    websiteId,
    { type, currency },
    { enabled },
  );

  const isPending = isLoading || isFetching;

  const rows = useMemo<RevenueMetricRow[]>(() => {
    if (!data?.length) {
      return [];
    }

    const denominator =
      totalRevenue > 0
        ? totalRevenue
        : data.reduce((sum, item) => sum + (Number(item.value) || 0), 0);

    return data.slice(0, MAX_ROWS).map(({ name, value, country }, index) => {
      const amount = Number(value) || 0;

      return {
        id: `${name}-${country ?? ''}-${index}`,
        label: name,
        country,
        count: amount,
        percent: denominator > 0 ? (amount / denominator) * 100 : 0,
      };
    });
  }, [data, totalRevenue]);

  const loadingRows = useLoadingRows(rows.length, isPending, MAX_ROWS);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  return (
    <Column
      flexGrow="1"
      className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
    >
      <DataTable
        data={rows}
        loading={isPending}
        loadingRows={loadingRows}
        emptyState={<Empty />}
        aria-busy={isPending}
        className="flex-1 content-start"
      >
        <DataColumn id="label" label={title} width="minmax(0, 1fr)">
          {(row: RevenueMetricRow) => (
            <Row alignItems="center" minWidth="0">
              <Text truncate>
                <MetricLabel type={type} data={row} />
              </Text>
            </Row>
          )}
        </DataColumn>
        <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
          {(row: RevenueMetricRow) => <PercentageProgress value={row.percent} showBar={!isPhone} />}
        </DataColumn>
        <DataColumn id="count" label={t(labels.revenue)} align="end" width="112px">
          {(row: RevenueMetricRow) => (
            <Row
              alignItems="center"
              justifyContent="flex-end"
              border="left"
              borderColor="input"
              paddingLeft="3"
              width="100%"
            >
              <Text weight="bold" className="tabular-nums" title={String(row.count)}>
                {formatLongCurrency(row.count, currency)}
              </Text>
            </Row>
          )}
        </DataColumn>
      </DataTable>
    </Column>
  );
}
