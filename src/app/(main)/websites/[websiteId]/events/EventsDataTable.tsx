import { useState } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useMessages, useWebsiteEventsQuery } from '@/components/hooks';
import { FilterButtons } from '@/components/input/FilterButtons';
import { EventsTable } from './EventsTable';

export function EventsDataTable({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const [view, setView] = useState('all');
  const query = useWebsiteEventsQuery(websiteId, { view });

  const buttons = [
    { id: 'all', label: t(labels.all) },
    { id: 'views', label: t(labels.views) },
    { id: 'events', label: t(labels.events) },
  ];

  const renderActions = () => (
    <FilterButtons
      items={buttons}
      value={view}
      onChange={setView}
      size="sm"
      itemClassName="text-xs"
    />
  );

  return (
    <DataGrid
      query={query}
      allowSearch={true}
      autoFocus={false}
      allowPaging={true}
      allowCardView={false}
      renderActions={renderActions}
    >
      {({ data }) => <EventsTable data={data} />}
    </DataGrid>
  );
}
