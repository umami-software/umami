import { List, ListItem } from '@umami/react-zen';
import { IconLabel } from '@/components/common/IconLabel';
import { LoadingPanel } from '@/components/common/LoadingPanel';
import { ListSkeleton } from '@/components/common/LoadingSkeletons';
import { useWebsiteSegmentsQuery } from '@/components/hooks';
import { ChartPie, UserPlus } from '@/components/icons';

export interface SegmentFiltersProps {
  websiteId?: string;
  segmentId: string;
  type?: string;
  onChange?: (id: string, type: string) => void;
}

export function SegmentFilters({
  websiteId,
  segmentId,
  type = 'segment',
  onChange,
}: SegmentFiltersProps) {
  const { data, isLoading, isFetching } = useWebsiteSegmentsQuery(websiteId, { type });

  const handleChange = (id: string) => {
    onChange?.(id, type);
  };

  return (
    <LoadingPanel
      data={data}
      isLoading={isLoading}
      isFetching={isFetching}
      isEmpty={!data?.data?.length}
      renderLoading={() => <ListSkeleton icon />}
    >
      {/* Capped so a selected row doesn't stretch across the whole dialog. */}
      <List
        selectionMode="single"
        value={[segmentId]}
        onValueChange={ids => handleChange(ids[0])}
        style={{ maxWidth: 400 }}
      >
        {data?.data?.map(item => {
          return (
            <ListItem key={item.id} value={item.id}>
              <IconLabel
                icon={type === 'segment' ? <ChartPie /> : <UserPlus />}
                label={item.name}
                labelProps={{ truncate: true, title: item.name }}
                style={{ minWidth: 0 }}
              />
            </ListItem>
          );
        })}
      </List>
    </LoadingPanel>
  );
}
