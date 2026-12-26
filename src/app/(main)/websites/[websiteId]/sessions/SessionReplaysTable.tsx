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
import { DateDistance } from '@/components/common/DateDistance';
import { useMessages, useMobile } from '@/components/hooks';

function formatDuration(ms: number) {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${minutes}:${secs.toString().padStart(2, '0')}`;
}

export function SessionReplaysTable({
  onPlay,
  selectedId,
  ...props
}: DataTableProps & { onPlay: (id: string) => void; selectedId?: string }) {
  const { t, labels } = useMessages();
  const { isMobile, isPhone } = useMobile();

  return (
    <DataTable {...props}>
      <DataColumn id="play" label="" width={isPhone ? '56px' : '80px'}>
        {(row: any) => (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant={row.id === selectedId ? 'default' : 'ghost'}
                  aria-label={t(labels.play)}
                  onClick={() => onPlay(row.id)}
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
      <DataColumn id="id" label={t(labels.replayId)} hidden={isMobile} />
      <DataColumn id="duration" label={t(labels.duration)} width="100px">
        {(row: any) => formatDuration(row.duration || 0)}
      </DataColumn>
      <DataColumn id="eventCount" label={t(labels.actions)} width="80px" />
      {/* With the replay ID hidden, Recorded takes the rest of the row and wraps. */}
      <DataColumn
        id="createdAt"
        label={t(labels.recorded)}
        width={isMobile ? 'minmax(0, 1fr)' : '160px'}
      >
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
    </DataTable>
  );
}
