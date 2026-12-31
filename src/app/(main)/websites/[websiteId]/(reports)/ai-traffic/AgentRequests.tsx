import { Column, DataColumn, DataTable, Heading, Text } from '@umami/react-zen';
import type { RequestRow } from '@/app/api/websites/[websiteId]/ai-requests/schema';
import { Empty } from '@/components/common/Empty';
import { ErrorMessage } from '@/components/common/ErrorMessage';
import { useApi, useDateParameters, useMessages } from '@/components/hooks';
import { formatLongNumber } from '@/lib/format';

export function AgentRequests({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { get, useQuery } = useApi();
  const { startAt, endAt } = useDateParameters();
  const { data, error, isLoading } = useQuery<{
    enabled: boolean;
    rows: RequestRow[];
    truncated: boolean;
  }>({
    queryKey: ['websites:ai-requests', { websiteId, startAt, endAt }],
    queryFn: () => get(`/websites/${websiteId}/ai-requests`, { startAt, endAt }),
  });
  if (error) return <ErrorMessage />;
  const rows = data?.rows.map((row, id) => ({ ...row, id: String(id) })) ?? [];
  return (
    <Column gap>
      <Text color="muted">{t('aiTraffic.requestDescription')}</Text>
      {data && !data.enabled && <Text>{t('aiTraffic.disabled')}</Text>}
      {data?.truncated && <Text>{t('aiTraffic.requestLimit')}</Text>}
      <Column gap="2">
        <Heading size="base">{t('aiTraffic.requests')}</Heading>
        <div style={{ overflowX: 'auto' }}>
          <DataTable
            data={rows}
            loading={isLoading}
            emptyState={<Empty />}
            style={{ minWidth: 800 }}
          >
            <DataColumn id="provider" label={t('aiTraffic.provider')} width="120px">
              {(row: RequestRow) => <Text weight="bold">{row.provider}</Text>}
            </DataColumn>
            <DataColumn id="role" label={t(labels.role)} width="160px">
              {(row: RequestRow) => t(`aiTraffic.roles.${row.role}`)}
            </DataColumn>
            <DataColumn id="verification" label={t('aiTraffic.verification')} width="142px">
              {(row: RequestRow) => t(`aiTraffic.${row.verification}`)}
            </DataColumn>
            <DataColumn id="urlPath" label={t(labels.path)} width="minmax(160px,1fr)">
              {(row: RequestRow) => (
                <Text truncate title={row.urlPath}>
                  {row.urlPath}
                </Text>
              )}
            </DataColumn>
            <DataColumn id="status" label="HTTP" align="end" width="80px">
              {(row: RequestRow) => row.status}
            </DataColumn>
            <DataColumn id="requests" label={t('aiTraffic.count')} align="end" width="118px">
              {(row: RequestRow) => formatLongNumber(row.requests)}
            </DataColumn>
          </DataTable>
        </div>
      </Column>
    </Column>
  );
}
