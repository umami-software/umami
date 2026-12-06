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
 * panel. Each tab mounts a new table, which would otherwise start without a count of its own.
 */
export function LoadingRowsProvider({ children }: { children: ReactNode }) {
  const lastRows = useRef<number | undefined>(undefined);

  return <LoadingRowsContext.Provider value={lastRows}>{children}</LoadingRowsContext.Provider>;
}

/**
 * How many placeholder rows a table shows while it loads: as many as it showed last, so the
 * table keeps its height instead of jumping to a fixed size and back.
 *
 * Uses, in order: the rows on screen now (a refetch that keeps the previous data), the rows
 * this table last showed, the rows the last table in the same `LoadingRowsProvider` showed, then
 * `fallback`. An empty result counts as one row, about the height of its message.
 */
export function useLoadingRows(rowCount: number, loading: boolean, fallback?: number) {
  const shared = useContext(LoadingRowsContext);
  // Read once, when this table mounts: the count the table it replaced left behind.
  const [inherited] = useState(() => shared?.current);
  const [lastRows, setLastRows] = useState<number | undefined>();

  useEffect(() => {
    if (!loading) {
      const rows = Math.max(rowCount, 1);

      setLastRows(rows);

      if (shared) {
        shared.current = rows;
      }
    }
  }, [loading, rowCount, shared]);

  return rowCount || lastRows || inherited || fallback;
}
