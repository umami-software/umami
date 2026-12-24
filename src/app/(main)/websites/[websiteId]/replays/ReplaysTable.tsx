import {
  Button,
  DataColumn,
  DataTable,
  type DataTableProps,
  Icon,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import { Play } from 'lucide-react';
import { useEffect } from 'react';
import { SessionCardSkeleton } from '@/app/(main)/websites/[websiteId]/sessions/SessionCard';
import { Avatar } from '@/components/common/Avatar';
import { DateDistance } from '@/components/common/DateDistance';
import Link from '@/components/common/Link';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages, useNavigation } from '@/components/hooks';
import { clearReplays, setReplays } from '@/store/replays';
import { formatDuration, ReplayCard } from './ReplayCard';

export function ReplaysTable({ websiteId, ...props }: DataTableProps & { websiteId: string }) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();
  const { router, updateParams } = useNavigation();

  useEffect(() => {
    setReplays(websiteId, 'replays', props.data || []);

    return () => clearReplays(websiteId, 'replays');
  }, [websiteId, props.data]);

  return (
    <DataTable
      {...props}
      renderCard={(row: any) => (
        <ReplayCard
          replay={row}
          href={updateParams({ replay: row.id })}
          sessionHref={updateParams({ session: row.sessionId })}
        />
      )}
      renderCardSkeleton={() => <SessionCardSkeleton />}
    >
      <DataColumn id="play" label="" width="80px">
        {(row: any) => (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="ghost"
                  aria-label={t(labels.play)}
                  onClick={() => router.push(updateParams({ replay: row.id }))}
                />
              }
            >
              <Icon>
                <Play />
              </Icon>
            </TooltipTrigger>
            <TooltipContent>{t(labels.play)}</TooltipContent>
          </Tooltip>
        )}
      </DataColumn>
      <DataColumn id="id" label={t(labels.session)} width="100px">
        {(row: any) => (
          <Link href={updateParams({ session: row.sessionId })}>
            <Avatar seed={row.sessionId} size={32} />
          </Link>
        )}
      </DataColumn>
      <DataColumn id="duration" label={t(labels.duration)} width="100px">
        {(row: any) => formatDuration(row.duration || 0)}
      </DataColumn>
      <DataColumn id="eventCount" label={t(labels.actions)} width="80px" />
      <DataColumn id="location" label={t(labels.location)}>
        {(row: any) => (
          <TypeIcon type="country" value={row.country}>
            {row.city ? `${row.city}, ` : ''}
            {formatValue(row.country, 'country')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="browser" label={t(labels.browser)} width="140px">
        {(row: any) => (
          <TypeIcon type="browser" value={row.browser}>
            {formatValue(row.browser, 'browser')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="os" label={t(labels.os)} width="140px">
        {(row: any) => (
          <TypeIcon type="os" value={row.os}>
            {formatValue(row.os, 'os')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="device" label={t(labels.device)} width="140px">
        {(row: any) => (
          <TypeIcon type="device" value={row.device}>
            {formatValue(row.device, 'device')}
          </TypeIcon>
        )}
      </DataColumn>
      <DataColumn id="createdAt" label={t(labels.recorded)} width="160px">
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
    </DataTable>
  );
}
