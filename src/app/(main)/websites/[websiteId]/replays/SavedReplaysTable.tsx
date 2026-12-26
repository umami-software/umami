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
import { DateDistance } from '@/components/common/DateDistance';
import { useMessages, useMobile, useNavigation } from '@/components/hooks';
import { clearReplays, setReplays } from '@/store/replays';

export function SavedReplaysTable({ websiteId, ...props }: DataTableProps & { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams } = useNavigation();
  const { isMobile } = useMobile();

  useEffect(() => {
    setReplays(websiteId, 'saved', props.data || []);

    return () => clearReplays(websiteId, 'saved');
  }, [websiteId, props.data]);

  return (
    <DataTable {...props}>
      <DataColumn id="play" label="" width="80px">
        {(row: any) => (
          <Tooltip>
            <TooltipTrigger
              delay={0}
              render={
                <Button
                  variant="ghost"
                  aria-label={t(labels.play)}
                  onClick={() => router.push(updateParams({ replay: row.visitId }))}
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
      <DataColumn id="name" label={t(labels.name)} />
      <DataColumn id="visitId" label={t(labels.replayId)} hidden={isMobile} />
      <DataColumn id="createdAt" label={t(labels.created)} width="160px">
        {(row: any) => <DateDistance date={new Date(row.createdAt)} />}
      </DataColumn>
    </DataTable>
  );
}
