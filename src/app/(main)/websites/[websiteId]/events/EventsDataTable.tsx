import { useState } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useMessages, useMobile, useWebsiteEventsQuery } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { EventsTable } from './EventsTable';

export function EventsDataTable({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const [view, setView] = useState('all');
  const query = useWebsiteEventsQuery(websiteId, { view });

  const items = [
    { value: 'all', label: t(labels.all) },
    { value: 'views', label: t(labels.views) },
    { value: 'events', label: t(labels.events) },
  ];

  return (
    <DataGrid
      query={query}
      allowSearch={true}
      autoFocus={false}
      allowPaging={true}
      allowCardView={isMobile}
      renderFilters={() => <SegmentedControl items={items} value={view} onChange={setView} />}
    >
      {({ data }) => <EventsTable data={data} />}
    </DataGrid>
  );
}
