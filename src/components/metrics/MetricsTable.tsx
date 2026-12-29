import { Column, cn, DataColumn, DataTable, Icon, Row, Text } from '@umami/react-zen';
import { type ReactNode, useEffect, useMemo } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { LinkButton } from '@/components/common/LinkButton';
import { PercentageProgress, PercentageText } from '@/components/common/PercentageBar';
import {
  useLoadingRows,
  useMessages,
  useMobile,
  useNavigation,
  useShare,
  useWebsiteMetricsQuery,
} from '@/components/hooks';
import { ArrowRight } from '@/components/icons';
import type { labels as messageLabels } from '@/components/messages';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { percentFilter } from '@/lib/filters';
import { formatLongNumber } from '@/lib/format';
import { buildPath } from '@/lib/url';

export const METRIC_TYPE_LABEL_KEYS: Record<string, keyof typeof messageLabels> = {
  path: 'path',
  fullPath: 'url',
  entry: 'entry',
  exit: 'exit',
  title: 'pageTitle',
  query: 'query',
  referrer: 'referrer',
  domain: 'domain',
  channel: 'channel',
  country: 'country',
  region: 'region',
  city: 'city',
  browser: 'browser',
  os: 'os',
  device: 'device',
  language: 'language',
  screen: 'screen',
  utmSource: 'utmSource',
  utmMedium: 'utmMedium',
  utmCampaign: 'utmCampaign',
  utmContent: 'utmContent',
  utmTerm: 'utmTerm',
  event: 'event',
  hostname: 'hostname',
  tag: 'tag',
  distinctId: 'distinctId',
};

interface MetricsRow {
  label: string;
  count: number;
  percent: number;
  [key: string]: any;
}

export interface MetricsTableProps {
  websiteId: string;
  type: string;
  title?: string;
  metric?: string;
  dataFilter?: (data: any) => any;
  limit?: number;
  showMore?: boolean;
  showPercentage?: boolean;
  /**
   * Shows each row's share as a progress bar with its percentage, before the count (default: true).
   * When false, the percentage is shown as text after the count. Needs `showPercentage`.
   */
  showProgress?: boolean;
  filterLink?: boolean;
  params?: Record<string, any>;
  /** Renders each row's change from a comparison period, in its own first column. */
  renderChange?: (row: MetricsRow, index: number) => ReactNode;
  formatCount?: (n: number) => string;
  onDataLoad?: (data: any) => void;
}

export function MetricsTable({
  websiteId,
  type,
  title,
  metric,
  dataFilter,
  limit,
  showMore = false,
  showPercentage = true,
  showProgress = true,
  filterLink = true,
  params,
  renderChange,
  formatCount = formatLongNumber,
  onDataLoad,
}: MetricsTableProps) {
  const { query, renderUrl, linkId, pixelId } = useNavigation();
  const share = useShare();
  const { t, labels } = useMessages();
  const { isPhone } = useMobile();
  const { data, isLoading, isFetching, error } = useWebsiteMetricsQuery(websiteId, {
    type,
    limit,
    ...params,
  });

  const filteredData = useMemo<MetricsRow[]>(() => {
    if (data) {
      let items = data as any[];

      if (dataFilter) {
        if (Array.isArray(dataFilter)) {
          items = dataFilter.reduce((arr, filter) => {
            return filter(arr);
          }, items);
        } else {
          items = dataFilter(items);
        }
      }

      items = percentFilter(items);

      // The API returns every channel regardless of the limit. Cut them after the percentages, so
      // each one is still a share of all channels.
      if (limit) {
        items = items.slice(0, limit);
      }

      return items.map(({ x, y, z, ...props }) => ({ label: x, count: y, percent: z, ...props }));
    }
    return [];
  }, [data, dataFilter, limit, type]);

  useEffect(() => {
    if (data) {
      onDataLoad?.(data);
    }
  }, [data]);

  // The full list for this metric, on the metrics page of the website, link or pixel.
  const getMoreUrl = () => {
    if (share) {
      return buildPath(`/share/${share.slug}/metrics`, { ...query, view: type });
    }

    const path = linkId
      ? `/links/${linkId}`
      : pixelId
        ? `/pixels/${pixelId}`
        : `/websites/${websiteId}`;

    return renderUrl(`${path}/metrics`, { view: type });
  };

  const isPending = isLoading || isFetching;
  const loadingRows = useLoadingRows(filteredData.length, isPending, limit);
  const withProgress = showPercentage && showProgress;
  const hasFooter = showMore && !!limit;
  const labelKey = METRIC_TYPE_LABEL_KEYS[type];
  const resolvedTitle = title ?? (labelKey ? t(labels[labelKey]) : type);
  const resolvedMetric = metric ?? t(type === 'event' ? labels.count : labels.visitors);

  if (error && !isPending) {
    return <ErrorMessage />;
  }

  if (!data && !isPending) {
    return null;
  }

  return (
    // Grows to fill its container, with the table frame taking the extra height and the footer
    // staying at the bottom, so tables side by side in a row line up. DataTable wraps its table in
    // a container, which has to grow too.
    <Column
      flexGrow="1"
      className="[&>[data-slot=table-container]]:flex [&>[data-slot=table-container]]:flex-1 [&>[data-slot=table-container]]:flex-col"
    >
      <DataTable
        data={filteredData}
        getRowId={(row: MetricsRow, index) => `${row.label}${index}`}
        loading={isPending}
        // As many as the table last showed, so its height holds while it loads.
        loadingRows={loadingRows}
        emptyState={<Empty />}
        // Rows keep their height when the frame grows; the extra space sits below them.
        className={cn('flex-1 content-start', hasFooter && 'rounded-b-none')}
      >
        {renderChange && (
          // Each row is its own grid, so an auto width would differ per row and misalign the labels.
          <DataColumn id="change" label={t(labels.change)} align="end" width="96px">
            {(row: MetricsRow, index: number) => renderChange(row, index)}
          </DataColumn>
        )}
        <DataColumn id="label" label={resolvedTitle} width="minmax(0, 1fr)">
          {(row: MetricsRow) => (
            <Row alignItems="center" minWidth="0">
              <Text truncate>
                {filterLink ? (
                  <MetricLabel type={type} data={row} />
                ) : (
                  (row.label ?? t(labels.unknown))
                )}
              </Text>
            </Row>
          )}
        </DataColumn>
        {withProgress && (
          // On a phone the labels need the bar's space, so only the percentage is shown.
          <DataColumn id="percent" align="end" width={isPhone ? 'auto' : 'minmax(0, 136px)'}>
            {(row: MetricsRow) => (
              <PercentageProgress value={row.percent ?? 0} showBar={!isPhone} />
            )}
          </DataColumn>
        )}
        <DataColumn
          id="count"
          label={resolvedMetric}
          align="end"
          // A fixed width keeps the separator lined up, since each row is its own grid.
          width={withProgress ? '88px' : 'auto'}
        >
          {(row: MetricsRow) => {
            const count = (
              <Text weight="bold" className="tabular-nums" title={String(row.count)}>
                {formatCount(row.count ?? 0)}
              </Text>
            );

            return withProgress ? (
              // A separator between the percentage and the count, as the text percentage has.
              <Row
                alignItems="center"
                justifyContent="flex-end"
                border="left"
                borderColor="input"
                paddingLeft="3"
                width="100%"
              >
                {count}
              </Row>
            ) : (
              count
            );
          }}
        </DataColumn>
        {showPercentage && !showProgress && (
          <DataColumn id="percent" width="64px">
            {(row: MetricsRow) => <PercentageText value={row.percent ?? 0} />}
          </DataColumn>
        )}
      </DataTable>
      {hasFooter && (
        // DataTable has no footer slot, so the footer row continues the table's border below it.
        <Row
          data-slot="data-table-footer"
          justifyContent="flex-end"
          paddingX="2"
          paddingY="1"
          className="rounded-b-lg border border-t-0 border-default bg-card"
        >
          <LinkButton href={getMoreUrl()} variant="ghost" size="sm">
            <Row alignItems="center" gap="2">
              <Text>{t(labels.more)}</Text>
              <Icon>
                <ArrowRight />
              </Icon>
            </Row>
          </LinkButton>
        </Row>
      )}
    </Column>
  );
}
