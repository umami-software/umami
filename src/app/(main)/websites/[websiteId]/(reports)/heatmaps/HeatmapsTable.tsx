'use client';
import { DataColumn, DataTable, type DataTableSorting, Row, Text } from '@umami/react-zen';
import { useEffect, useMemo, useState } from 'react';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { TextLink } from '@/components/common/TextLink';
import { useMessages, useMobile } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { formatLongNumber } from '@/lib/format';
import type { HeatmapMode, HeatmapPage } from '@/queries/sql';
import { useReportModal } from '../ReportModal';
import styles from './Heatmap.module.css';

const PAGE_SIZE = 20;
// On phones the number columns narrow so Pages, Visitors and Clicks fit without scrolling sideways.
const PHONE_NUMBER_WIDTH = '80px';

interface HeatmapPageRow {
  id: string;
  urlPath: string;
  sessions: number;
  count: number;
  perVisitor: number;
}

export interface HeatmapsTableProps {
  pages: HeatmapPage[];
  mode: HeatmapMode;
  loading?: boolean;
  error?: unknown;
  search?: string;
}

export function HeatmapsTable({
  pages,
  mode,
  loading = false,
  error,
  search = '',
}: HeatmapsTableProps) {
  const { t, labels } = useMessages();
  const { getHref } = useReportModal('heatmap');
  const { isPhone } = useMobile();
  const [pageIndex, setPageIndex] = useState(0);
  const [sorting, setSorting] = useState<DataTableSorting>([]);

  useEffect(() => {
    setPageIndex(0);
  }, [search, mode]);

  useEffect(() => {
    setSorting([]);
  }, [mode]);

  const rows = useMemo<HeatmapPageRow[]>(
    () =>
      pages.map(page => ({
        id: page.urlPath,
        urlPath: page.urlPath,
        sessions: page.sessions,
        count: page.count,
        perVisitor: page.sessions ? page.count / page.sessions : 0,
      })),
    [pages],
  );

  if (error && !loading) {
    return <ErrorMessage />;
  }

  return (
    <OverlayScrollArea orientation="horizontal">
      <DataTable
        data={rows}
        getRowId={row => row.urlPath}
        sorting={sorting}
        onSortingChange={setSorting}
        pageSize={PAGE_SIZE}
        pageIndex={pageIndex}
        onPageIndexChange={setPageIndex}
        loading={loading}
        loadingRows={10}
        aria-busy={loading}
        emptyState={<Empty message={search ? 'No matching pages' : undefined} />}
      >
        <DataColumn
          id="urlPath"
          label={t(labels.pages)}
          width={isPhone ? 'minmax(0, 1fr)' : 'minmax(240px, 2fr)'}
          sortable
        >
          {(row: HeatmapPageRow) => (
            <Row overflow="hidden" minWidth="0">
              <TextLink
                href={getHref(row.urlPath)}
                scroll={false}
                title={row.urlPath}
                className={styles.pageLink}
              >
                <PagePath path={row.urlPath} />
              </TextLink>
            </Row>
          )}
        </DataColumn>
        <DataColumn
          id="sessions"
          label={t(labels.visitors)}
          align="end"
          width={isPhone ? PHONE_NUMBER_WIDTH : '120px'}
          sortable
        >
          {(row: HeatmapPageRow) => (
            <Text weight="bold" className={tableStyles.number} title={String(row.sessions)}>
              {formatLongNumber(row.sessions)}
            </Text>
          )}
        </DataColumn>
        <DataColumn
          id="count"
          label={mode === 'scroll' ? 'Scroll events' : 'Clicks'}
          align="end"
          width={isPhone ? PHONE_NUMBER_WIDTH : '130px'}
          sortable
        >
          {(row: HeatmapPageRow) => (
            <Text className={tableStyles.number} title={String(row.count)}>
              {formatLongNumber(row.count)}
            </Text>
          )}
        </DataColumn>
        {mode === 'click' && (
          <DataColumn
            id="perVisitor"
            label="Clicks / visitor"
            align="end"
            width="140px"
            hidden={isPhone}
            sortable
          >
            {(row: HeatmapPageRow) => (
              <Text color="muted" className={tableStyles.number}>
                {row.perVisitor.toFixed(1)}
              </Text>
            )}
          </DataColumn>
        )}
      </DataTable>
    </OverlayScrollArea>
  );
}

/**
 * Splits nested paths so repeated parent prefixes (`/docs/guides/`) sit in muted text while the
 * page's own final segment stays prominent.
 */
function PagePath({ path }: { path: string }) {
  const trimmed = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
  const lastSlash = trimmed.lastIndexOf('/');

  if (lastSlash <= 0) {
    return (
      <span className={styles.pagePath}>
        <span className={styles.pagePathLeaf}>{path}</span>
      </span>
    );
  }

  return (
    <span className={styles.pagePath}>
      <span className={styles.pagePathPrefix}>{path.slice(0, lastSlash + 1)}</span>
      <span className={styles.pagePathLeaf}>{path.slice(lastSlash + 1)}</span>
    </span>
  );
}
