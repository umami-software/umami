import { Column, DataColumn, DataTable, Row, Text } from '@umami/react-zen';
import { type ReactNode, useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { GridRow, SECTION_GAP } from '@/components/common/GridRow';
import { PercentageProgress } from '@/components/common/PercentageBar';
import { ToggleTabs } from '@/components/common/ToggleTabs';
import { useAttributionQuery, useLoadingRows, useMessages, useMobile } from '@/components/hooks';
import { MetricCard } from '@/components/metrics/MetricCard';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { MetricsBar } from '@/components/metrics/MetricsBar';
import { percentFilter } from '@/lib/filters';
import { formatLongNumber } from '@/lib/format';

const DEFAULT_LOADING_ROWS = 6;

interface AttributionRow {
  id: string;
  label: string;
  count: number;
  percent: number;
}

export interface AttributionProps {
  websiteId: string;
  startDate: Date;
  endDate: Date;
  model: string;
  type: string;
  step: string;
  controls?: ReactNode;
}

export function Attribution({
  websiteId,
  startDate,
  endDate,
  model,
  type,
  step,
  controls,
}: AttributionProps) {
  const { data, error, isLoading, isFetching } = useAttributionQuery(
    {
      websiteId,
      startDate,
      endDate,
      model,
      type,
      step,
    },
    { enabled: !!step },
  );

  const { t, labels } = useMessages();
  const isPending = isLoading || isFetching;
  const { pageviews = 0, visitors = 0, visits = 0 } = data?.total || {};

  const metrics = [
    {
      value: visitors,
      label: t(labels.visitors),
      formatValue: formatLongNumber,
    },
    {
      value: visits,
      label: t(labels.visits),
      formatValue: formatLongNumber,
    },
    {
      value: pageviews,
      label: t(labels.views),
      formatValue: formatLongNumber,
    },
  ];

  if (error && !isPending) {
    return (
      <Column gap>
        {controls}
        <ErrorMessage />
      </Column>
    );
  }

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        {controls}
        <MetricsBar aria-busy={isPending}>
          {metrics.map(({ label, value, formatValue }) => (
            <MetricCard
              key={label}
              value={value}
              label={label}
              formatValue={formatValue}
              loading={isPending}
            />
          ))}
        </MetricsBar>
      </Column>
      <GridRow layout="two">
        <Column>
          <ToggleTabs
            title={t(labels.sources)}
            items={[
              {
                id: 'referrer',
                label: t(labels.referrers),
                content: (
                  <AttributionTable
                    data={data?.referrer}
                    title={t(labels.referrer)}
                    metricType="referrer"
                    loading={isPending}
                  />
                ),
              },
              {
                id: 'paidAds',
                label: t(labels.paidAds),
                content: (
                  <AttributionTable
                    data={data?.paidAds}
                    title={t(labels.paidAds)}
                    loading={isPending}
                  />
                ),
              },
            ]}
          />
        </Column>
        <Column>
          <ToggleTabs
            title={t(labels.utm)}
            items={[
              {
                id: 'utm_source',
                label: t(labels.source),
                content: (
                  <AttributionTable
                    data={data?.utm_source}
                    title={t(labels.source)}
                    metricType="utmSource"
                    loading={isPending}
                  />
                ),
              },
              {
                id: 'utm_medium',
                label: t(labels.medium),
                content: (
                  <AttributionTable
                    data={data?.utm_medium}
                    title={t(labels.medium)}
                    metricType="utmMedium"
                    loading={isPending}
                  />
                ),
              },
              {
                id: 'utm_campaign',
                label: t(labels.campaign),
                content: (
                  <AttributionTable
                    data={data?.utm_campaign}
                    title={t(labels.campaign)}
                    metricType="utmCampaign"
                    loading={isPending}
                  />
                ),
              },
              {
                id: 'utm_content',
                label: t(labels.content),
                content: (
                  <AttributionTable
                    data={data?.utm_content}
                    title={t(labels.content)}
                    metricType="utmContent"
                    loading={isPending}
                  />
                ),
              },
              {
                id: 'utm_term',
                label: t(labels.term),
                content: (
                  <AttributionTable
                    data={data?.utm_term}
                    title={t(labels.term)}
                    metricType="utmTerm"
                    loading={isPending}
                  />
                ),
              },
            ]}
          />
        </Column>
      </GridRow>
    </Column>
  );
}

function AttributionTable({
  data,
  title,
  metricType,
  loading,
}: {
  data?: { name: string; value: number }[];
  title: string;
  metricType?: string;
  loading: boolean;
}) {
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();

  const rows = useMemo<AttributionRow[]>(() => {
    if (!data?.length) {
      return [];
    }

    return percentFilter(
      data.map(({ name, value }) => ({
        x: name,
        y: Number(value) || 0,
      })),
    ).map(({ x, y, z }, index) => ({
      id: `${x}-${index}`,
      label: x,
      count: y,
      percent: z,
    }));
  }, [data]);

  const loadingRows = useLoadingRows(rows.length, loading, DEFAULT_LOADING_ROWS);

  return (
    <Column
      flexGrow="1"
      className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
    >
      <DataTable
        data={rows}
        loading={loading}
        loadingRows={loadingRows}
        emptyState={<Empty />}
        aria-busy={loading}
        className="flex-1 content-start"
      >
        <DataColumn id="label" label={title} width="minmax(0, 1fr)">
          {(row: AttributionRow) => (
            <Row alignItems="center" minWidth="0">
              <Text truncate title={row.label || undefined}>
                {metricType ? (
                  <MetricLabel type={metricType} data={row} />
                ) : (
                  row.label || t(labels.unknown)
                )}
              </Text>
            </Row>
          )}
        </DataColumn>
        <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
          {(row: AttributionRow) => <PercentageProgress value={row.percent} showBar={!isPhone} />}
        </DataColumn>
        <DataColumn id="count" label={t(labels.visitors)} align="end" width="88px">
          {(row: AttributionRow) => (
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
    </Column>
  );
}
