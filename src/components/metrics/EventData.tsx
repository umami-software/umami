import { Column, Text } from '@umami/react-zen';
import type { CSSProperties } from 'react';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FieldsSkeleton } from '@/components/common/LoadingSkeletons';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useEventDataQuery } from '@/components/hooks';
import { getDisplayValue } from '@/lib/data';
import styles from './EventData.module.css';

const ROWS_PER_COLUMN = 8;
const MAX_COLUMNS = 3;

/**
 * An event's properties for a popover: each name in bold, its value below. Long lists wrap into
 * columns, and scroll when they still don't fit on screen.
 */
export function EventData({ websiteId, eventId }: { websiteId: string; eventId: string }) {
  const { data, isLoading, error } = useEventDataQuery(websiteId, eventId);
  const columnCount = Math.min(
    Math.max(Math.ceil((data?.length ?? 0) / ROWS_PER_COLUMN), 1),
    MAX_COLUMNS,
  );

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => (
        <Column width="240px">
          <FieldsSkeleton count={4} columns={1} />
        </Column>
      )}
    >
      <OverlayScrollArea className={styles.scroll}>
        <div className={styles.list} style={{ '--column-count': columnCount } as CSSProperties}>
          {data?.map(row => {
            return (
              <Column key={row.dataKey} gap="1" className={styles.item}>
                <Text weight="bold" style={{ overflowWrap: 'anywhere' }}>
                  {row.dataKey}
                </Text>
                <Text color="muted" style={{ overflowWrap: 'anywhere' }}>
                  {getDisplayValue(row)}
                </Text>
              </Column>
            );
          })}
        </div>
      </OverlayScrollArea>
    </LoadingPanel>
  );
}
