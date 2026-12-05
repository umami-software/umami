import type { UseQueryResult } from '@tanstack/react-query';
import {
  Column,
  Icon,
  Row,
  SearchField,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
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
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { Pager } from '@/components/common/Pager';
import { useMessages, useMobile, useNavigation } from '@/components/hooks';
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
                  // Keep the height steady when refetching a page that already has rows.
                  loadingRows: rowCount || DEFAULT_LOADING_ROWS,
                })
              : child}
          </Column>
        </div>
      </OverlayScrollArea>
    );
  };

  const displayModeItems: { id: DisplayMode; label: string; icon: ReactNode }[] = [
    { id: 'table', label: t(labels.switchToTableView), icon: <Table2 /> },
    { id: 'cards', label: t(labels.switchToCardView), icon: <LayoutGrid /> },
  ];

  const displayModeToggle = (
    <ToggleGroup
      value={[displayMode ?? 'table']}
      onValueChange={values => {
        const next = values[0] as DisplayMode | undefined;

        // Pressing the selected item would clear the group; keep a mode selected.
        if (next) {
          handleDisplayModeChange(next);
        }
      }}
    >
      {displayModeItems.map(({ id, label, icon }) => (
        <Tooltip key={id}>
          {/* The item renders the trigger, not the other way round: the trigger's props would
              replace the item's data-slot, and the group's selected highlight looks for it. */}
          <ToggleGroupItem value={id} aria-label={label} render={<TooltipTrigger delay={0} />}>
            <Icon>{icon}</Icon>
          </ToggleGroupItem>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  );

  return (
    <Column gap="4" minHeight="300px">
      <Row alignItems="center" wrap="wrap" gap>
        {allowSearch && (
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
        )}
        <Row
          alignItems="center"
          gap
          style={
            isMobile ? { width: '100%', justifyContent: 'flex-start' } : { marginLeft: 'auto' }
          }
        >
          {allowCardView && !isMobile && displayModeToggle}
          {renderActions?.()}
        </Row>
      </Row>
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
