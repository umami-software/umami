import type { UseQueryResult } from '@tanstack/react-query';
import { Column, Row, SearchField } from '@umami/react-zen';
import { LayoutGrid, Table2 } from 'lucide-react';
import {
  cloneElement,
  isValidElement,
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { DataToolbar } from '@/components/common/DataToolbar';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Pager } from '@/components/common/Pager';
import { useLoadingRows, useMessages, useMobile, useNavigation } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { getItem, setItem } from '@/lib/storage';
import type { PageResult } from '@/lib/types';

const DEFAULT_SEARCH_DELAY = 600;
const DISPLAY_MODE_STORAGE_KEY = 'umami.datagrid.displayMode';
// Cards fill as many columns as fit at this width; narrow screens get one.
const DEFAULT_CARD_MIN_WIDTH = '360px';
// Even, so placeholder cards fill a 1-, 2- or 3-column grid without a ragged last row.
const DEFAULT_LOADING_ROWS = 6;

type DisplayMode = 'table' | 'cards';

export interface DataGridProps {
  query: UseQueryResult<PageResult<any>, any>;
  searchDelay?: number;
  searchWidth?: number;
  allowSearch?: boolean;
  allowPaging?: boolean;
  autoFocus?: boolean;
  /**
   * Filters for the rows, shown right of search and before the view toggle: filter buttons
   * first, then a SegmentedControl.
   */
  renderFilters?: () => ReactNode;
  /** Buttons that act on the grid. Shown last, after the view toggle. */
  renderActions?: () => ReactNode;
  /** Shown inside the table, below its headers, when there are no rows. */
  renderEmpty?: () => ReactNode;
  /** In card view, the minimum width of a card. Cards fill as many columns as fit. */
  cardMinWidth?: string;
  /** Offer card view. When false the grid always shows a table and hides the view toggle. */
  allowCardView?: boolean;
  children: ReactNode | ((data: any) => ReactNode);
}

export function DataGrid({
  query,
  searchDelay = 600,
  searchWidth = 280,
  allowSearch,
  allowPaging = true,
  autoFocus,
  renderFilters,
  renderActions,
  renderEmpty,
  cardMinWidth = DEFAULT_CARD_MIN_WIDTH,
  allowCardView = true,
  children,
}: DataGridProps) {
  const { t, labels, messages } = useMessages();
  const { data, error, isLoading, isFetching } = query;
  const { router, updateParams, query: queryParams } = useNavigation();
  const [search, setSearch] = useState(queryParams?.search || data?.search || '');
  const pushedSearch = useRef<string | null>(null);
  const showPager = allowPaging && data && data.count > 0;
  const { isMobile } = useMobile();
  const [userDisplayMode, setUserDisplayMode] = useState<DisplayMode | null>(() => {
    const stored = getItem(DISPLAY_MODE_STORAGE_KEY);
    return stored === 'table' || stored === 'cards' ? stored : null;
  });

  const displayMode: DisplayMode | undefined = !allowCardView
    ? 'table'
    : isMobile
      ? 'cards'
      : (userDisplayMode ?? undefined);

  const handleDisplayModeChange = (next: DisplayMode) => {
    setItem(DISPLAY_MODE_STORAGE_KEY, next);
    setUserDisplayMode(next);
  };

  const handleSearch = (value: string) => {
    if (value !== search) {
      setSearch(value);
    }
  };

  const handlePageChange = useCallback(
    (page: number) => {
      router.push(updateParams({ search, page }));
    },
    [router, updateParams, search],
  );

  useEffect(() => {
    const currentSearch = queryParams?.search || '';
    const isOwnPush = currentSearch === pushedSearch.current;

    // Clear on every URL change so a push that never landed can't hide a later one.
    pushedSearch.current = null;

    // The URL is catching up with our own debounced push: keep anything typed since then.
    if (isOwnPush) {
      return;
    }

    setSearch(currentSearch);
  }, [queryParams?.search]);

  useEffect(() => {
    const currentSearch = queryParams?.search || '';

    if (search === currentSearch) {
      return;
    }

    const timer = window.setTimeout(() => {
      pushedSearch.current = search;
      router.push(updateParams({ search: search || undefined, page: 1 }));
    }, searchDelay || DEFAULT_SEARCH_DELAY);

    return () => window.clearTimeout(timer);
  }, [queryParams?.search, router, search, searchDelay, updateParams]);

  const isPending = isLoading || isFetching;
  // While loading, render the table with an empty page so it can show its own placeholder rows.
  const pageData = data ?? { data: [], count: 0, page: 1, pageSize: 0 };
  const rowCount = Array.isArray(data?.data) ? data.data.length : 0;
  const loadingRows = useLoadingRows(rowCount, isPending, DEFAULT_LOADING_ROWS);
  const child = typeof children === 'function' ? children(pageData) : children;

  const renderContent = () => {
    if (!isPending && error) {
      return <ErrorMessage />;
    }

    if (!isPending && !data) {
      return null;
    }

    // Without a table to hold it, show the empty message on its own.
    if (!isPending && !rowCount && !isValidElement(child)) {
      return renderEmpty ? renderEmpty() : <Empty />;
    }

    return (
      <OverlayScrollArea orientation="horizontal">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)' }}>
          <Column>
            {isValidElement(child)
              ? cloneElement(child as ReactElement<any>, {
                  displayMode,
                  cardMinWidth,
                  loading: isPending,
                  // An empty result keeps the table's headers, matching the loading state.
                  emptyState: renderEmpty ? renderEmpty() : t(messages.noDataAvailable),
                  // As many as the table last showed, so its height holds while it loads.
                  loadingRows,
                })
              : child}
          </Column>
        </div>
      </OverlayScrollArea>
    );
  };

  return (
    <Column gap="4" minHeight="300px">
      <DataToolbar
        search={
          allowSearch && (
            <div style={{ width: '100%', maxWidth: searchWidth }}>
              <SearchField
                value={search}
                onSearch={handleSearch}
                delay={0}
                autoFocus={autoFocus}
                placeholder={t(labels.search)}
                className="w-full"
              />
            </div>
          )
        }
      >
        {renderFilters?.()}
        {allowCardView && !isMobile && (
          <SegmentedControl
            iconOnly
            value={displayMode ?? 'table'}
            onChange={handleDisplayModeChange}
            items={[
              { value: 'table', label: t(labels.switchToTableView), icon: <Table2 /> },
              { value: 'cards', label: t(labels.switchToCardView), icon: <LayoutGrid /> },
            ]}
          />
        )}
        {renderActions?.()}
      </DataToolbar>
      {renderContent()}
      {showPager && (
        <Row>
          <Pager
            page={data.page}
            pageSize={data.pageSize}
            count={data.count}
            isCapped={data.isCapped}
            onPageChange={handlePageChange}
          />
        </Row>
      )}
    </Column>
  );
}
