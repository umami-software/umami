import { Column, DataColumn, DataTable, Row, SearchInput } from '@umami/react-zen';
import { type ReactNode, useEffect, useState } from 'react';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Pager } from '@/components/common/Pager';
import { useFormat, useMessages, useWebsiteExpandedMetricsQuery } from '@/components/hooks';
import { DownloadButton } from '@/components/input/DownloadButton';
import { MetricLabel } from '@/components/metrics/MetricLabel';
import { DEFAULT_PAGE_SIZE, SESSION_COLUMNS } from '@/lib/constants';
import { formatShortTime } from '@/lib/format';

export interface MetricsExpandedTableProps {
  websiteId: string;
  type?: string;
  title?: string;
  dataFilter?: (data: any) => any;
  onSearch?: (search: string) => void;
  params?: { [key: string]: any };
  allowSearch?: boolean;
  allowDownload?: boolean;
  renderLabel?: (row: any, index: number) => ReactNode;
  children?: ReactNode;
}

export function MetricsExpandedTable({
  websiteId,
  type,
  title,
  params,
  allowSearch = true,
  allowDownload = true,
  children,
}: MetricsExpandedTableProps) {
  const [search, setSearch] = useState('');
  const [inputValue, setInputValue] = useState('');
  const [page, setPage] = useState(1);
  const { t, labels, messages } = useMessages();
  const { formatValue } = useFormat();
  const isType = ['browser', 'country', 'device', 'os'].includes(type);
  const showBounceDuration = SESSION_COLUMNS.includes(type);

  const { data, isLoading, isFetching, error } = useWebsiteExpandedMetricsQuery(websiteId, {
    type,
    search: isType ? undefined : search,
    ...params,
  });

  useEffect(() => {
    setPage(1);
  }, [type, search]);

  // These types are stored as codes (US, ios) but shown as names (United States, iOS), so the
  // server cannot search them. Filter the loaded rows by the shown name or the code instead.
  const query = isType ? search.trim().toLowerCase() : '';
  const items = data
    ?.map(({ name, ...props }) => ({ label: name, ...props }))
    .filter(
      ({ label }) =>
        !query ||
        [label, formatValue(label, type)].some(value =>
          value?.toString().toLowerCase().includes(query),
        ),
    );
  const pageItems = items?.slice((page - 1) * DEFAULT_PAGE_SIZE, page * DEFAULT_PAGE_SIZE);
  const isPending = isLoading || isFetching;
  const hasSearch = Boolean(search.trim() || inputValue.trim());
  const searchDisabled = !isPending && !hasSearch && (!items || items.length === 0);

  return (
    <Column gap>
      <Row alignItems="center">
        {allowSearch && (
          <Row width="280px">
            {/* Uncontrolled: `search` only updates after the delay, so binding it to the box would undo each keystroke. */}
            <SearchInput
              onValueChange={setInputValue}
              onSearch={setSearch}
              delay={300}
              disabled={searchDisabled}
              style={{ width: '100%' }}
            />
          </Row>
        )}
        <Row justifyContent="flex-end" flexGrow={1} gap>
          {children}
          {allowDownload && <DownloadButton filename={type} data={data} />}
        </Row>
      </Row>
      {error && !isPending ? (
        <ErrorMessage />
      ) : (
        <OverlayScrollArea orientation="horizontal">
          <Column>
            {(pageItems || isPending) && (
              <DataTable
                data={pageItems ?? []}
                loading={isPending}
                emptyState={t(messages.noDataAvailable)}
              >
                <DataColumn id="label" label={title} width="minmax(200px, 2fr)" align="start">
                  {row => (
                    <Row overflow="hidden">
                      <MetricLabel type={type} data={row} />
                    </Row>
                  )}
                </DataColumn>
                <DataColumn id="visitors" label={t(labels.visitors)} align="end" width="120px">
                  {row => row?.visitors?.toLocaleString()}
                </DataColumn>
                <DataColumn id="visits" label={t(labels.visits)} align="end" width="120px">
                  {row => row?.visits?.toLocaleString()}
                </DataColumn>
                <DataColumn id="pageviews" label={t(labels.views)} align="end" width="120px">
                  {row => Number(row?.pageviews).toLocaleString()}
                </DataColumn>
                {showBounceDuration && [
                  <DataColumn
                    key="bounceRate"
                    id="bounceRate"
                    label={t(labels.bounceRate)}
                    align="end"
                    width="120px"
                  >
                    {row => {
                      const n = (Math.min(row?.visits, row?.bounces) / row?.visits) * 100;
                      return `${Math.round(+n)}%`;
                    }}
                  </DataColumn>,

                  <DataColumn
                    key="visitDuration"
                    id="visitDuration"
                    label={t(labels.visitDuration)}
                    align="end"
                    width="120px"
                  >
                    {row => {
                      const n = row?.totaltime / row?.visits;
                      return `${+n < 0 ? '-' : ''}${formatShortTime(Math.abs(~~n), ['m', 's'], ' ')}`;
                    }}
                  </DataColumn>,
                ]}
              </DataTable>
            )}
          </Column>
        </OverlayScrollArea>
      )}
      {items && items.length > 0 && (
        <Row>
          <Pager
            page={page}
            pageSize={DEFAULT_PAGE_SIZE}
            count={items.length}
            onPageChange={setPage}
          />
        </Row>
      )}
    </Column>
  );
}
