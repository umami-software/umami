import {
  createContext,
  type ReactNode,
  type RefObject,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';

const LoadingRowsContext = createContext<RefObject<number | undefined> | null>(null);

/**
 * Shares the last row count between tables that take turns in one place, such as the tabs of a
 * panel. Each tab mounts a new `DataTable`, which retains its own row count once loaded but
 * starts without one on mount.
 */
export function LoadingRowsProvider({ children }: { children: ReactNode }) {
  const lastRows = useRef<number | undefined>(undefined);

  return <LoadingRowsContext.Provider value={lastRows}>{children}</LoadingRowsContext.Provider>;
}

/**
 * Initial `loadingRows` for a `DataTable` inside a `LoadingRowsProvider`: starts with the row
 * count the previous tab's table showed (or `fallback` on first mount), and records this table's
 * count for the next tab. Once mounted, `DataTable` itself retains its visible row count while
 * loading.
 */
export function useLoadingRows(rowCount: number, loading: boolean, fallback?: number) {
  const shared = useContext(LoadingRowsContext);
  // Read once, when this table mounts: the count the table it replaced left behind.
  const [inherited] = useState(() => shared?.current);

  useEffect(() => {
    if (shared && !loading) {
      shared.current = Math.max(rowCount, 1);
    }
  }, [loading, rowCount, shared]);

  return inherited ?? fallback;
}
