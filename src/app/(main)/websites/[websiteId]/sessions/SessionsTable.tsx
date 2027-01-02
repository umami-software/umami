import { DataColumn, DataTable, type DataTableProps, Text } from '@umami/react-zen';
import { useEffect } from 'react';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages } from '@/components/hooks';
import tableStyles from '@/components/metrics/MetricsTable.module.css';
import { formatLongNumber } from '@/lib/format';
import { clearSessions, setSessions } from '@/store/sessions';
import { SessionCard, SessionCardSkeleton } from './SessionCard';

export function SessionsTable({
  websiteId,
  getSessionHref,
  ...props
}: DataTableProps & { websiteId: string; getSessionHref?: (row: any) => string }) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  useEffect(() => {
    setSessions(websiteId, props.data || []);

    return () => clearSessions(websiteId);
  }, [websiteId, props.data]);

  const renderHref = (row: any) =>
    getSessionHref ? getSessionHref(row) : `/websites/${websiteId}/sessions/${row.id}`;

  return (
    <DataTable
      {...props}
      renderCard={(row: any) => (
        <SessionCard
          session={row}
          href={renderHref(row)}
          scroll={getSessionHref ? false : undefined}
        />
      )}
      renderCardSkeleton={() => <SessionCardSkeleton />}
    >
      <DataColumn id="id" label={t(labels.session)} width="80px">
        {(row: any) => (
          <Link href={renderHref(row)} scroll={getSessionHref ? false : undefined}>
            <Avatar seed={row.id} size={32} />
          </Link>
        )}
      </DataColumn>
      <DataColumn id="visits" label={t(labels.visits)} align="end" width="80px">
        {(row: any) => (
          <span className={tableStyles.number} title={String(row.visits ?? 0)}>
            {formatLongNumber(row.visits ?? 0)}
          </span>
        )}
      </DataColumn>
      <DataColumn id="views" label={t(labels.views)} align="end" width="80px">
        {(row: any) => (
          <span className={tableStyles.number} title={String(row.views ?? 0)}>
            {formatLongNumber(row.views ?? 0)}
          </span>
        )}
      </DataColumn>
      <DataColumn id="events" label={t(labels.events)} align="end" width="80px">
        {(row: any) => (
          <span className={tableStyles.number} title={String(row.events ?? 0)}>
            {formatLongNumber(row.events ?? 0)}
          </span>
        )}
      </DataColumn>
      <DataColumn id="location" label={t(labels.location)} width="minmax(180px, 2fr)">
        {(row: any) => {
          const location = `${row.city ? `${row.city}, ` : ''}${formatValue(row.country, 'country')}`;

          return (
            <TypeIcon type="country" value={row.country}>
              <Text truncate title={location}>
                {location}
              </Text>
            </TypeIcon>
          );
        }}
      </DataColumn>
      <DataColumn id="browser" label={t(labels.browser)} width="minmax(130px, 1fr)">
        {(row: any) => {
          const browser = formatValue(row.browser, 'browser');

          return (
            <TypeIcon type="browser" value={row.browser}>
              <Text truncate title={browser}>
                {browser}
              </Text>
            </TypeIcon>
          );
        }}
      </DataColumn>
      <DataColumn id="os" label={t(labels.os)} width="minmax(120px, 1fr)">
        {(row: any) => {
          const os = formatValue(row.os, 'os');

          return (
            <TypeIcon type="os" value={row.os}>
              <Text truncate title={os}>
                {os}
              </Text>
            </TypeIcon>
          );
        }}
      </DataColumn>
      <DataColumn id="device" label={t(labels.device)} width="minmax(110px, 1fr)">
        {(row: any) => {
          const device = formatValue(row.device, 'device');

          return (
            <TypeIcon type="device" value={row.device}>
              <Text truncate title={device}>
                {device}
              </Text>
            </TypeIcon>
          );
        }}
      </DataColumn>
      <DataColumn id="lastAt" label={t(labels.lastSeen)} width="160px">
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
    </DataTable>
  );
}
