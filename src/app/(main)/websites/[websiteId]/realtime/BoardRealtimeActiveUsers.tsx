import { Column, Skeleton, Text } from '@umami/react-zen';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { useActiveUsersQuery, useMessages } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { REALTIME_INTERVAL } from '@/lib/constants';
import { formatLongNumber } from '@/lib/format';

export function BoardRealtimeActiveUsers({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { data, isLoading, error } = useActiveUsersQuery(websiteId, {
    refetchInterval: REALTIME_INTERVAL,
  });
  const count = data?.visitors ?? 0;

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      error={error}
      minHeight="136px"
      renderLoading={() => (
        <Column alignItems="center" justifyContent="center" height="100%" gap="2">
          <Text size="6xl" weight="bold">
            <Skeleton
              style={{
                display: 'inline-block',
                width: '2ch',
                height: '1em',
                verticalAlign: 'middle',
              }}
            />
          </Text>
          <Text size="sm" color="muted">
            {t(labels.online)}
          </Text>
        </Column>
      )}
    >
      <Column alignItems="center" justifyContent="center" height="100%" gap="2">
        <Text size="6xl" weight="bold" className={tableStyles.number} title={String(count)}>
          {formatLongNumber(count)}
        </Text>
        <Text size="sm" color="muted">
          {t(labels.online)}
        </Text>
      </Column>
    </LoadingPanel>
  );
}
