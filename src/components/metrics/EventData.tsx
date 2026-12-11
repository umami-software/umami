import { Column, Text } from '@umami/react-zen';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { FieldsSkeleton } from '@/components/common/LoadingSkeletons';
import { useEventDataQuery } from '@/components/hooks';
import { getDisplayValue } from '@/lib/data';

/** An event's properties as a vertical list: each name in bold, its value below. */
export function EventData({ websiteId, eventId }: { websiteId: string; eventId: string }) {
  const { data, isLoading, error } = useEventDataQuery(websiteId, eventId);

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      renderLoading={() => <FieldsSkeleton count={4} columns={1} />}
    >
      <Column gap="3" minWidth="180px" style={{ maxWidth: 320 }}>
        {data?.map(row => {
          return (
            <Column key={row.dataKey} gap="1">
              <Text weight="bold" style={{ overflowWrap: 'anywhere' }}>
                {row.dataKey}
              </Text>
              <Text color="muted" style={{ overflowWrap: 'anywhere' }}>
                {getDisplayValue(row)}
              </Text>
            </Column>
          );
        })}
      </Column>
    </LoadingPanel>
  );
}
