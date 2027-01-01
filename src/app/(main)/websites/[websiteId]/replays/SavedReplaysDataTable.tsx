import type { ReactNode } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useSavedReplaysQuery } from '@/components/hooks';
import { SavedReplaysTable } from './SavedReplaysTable';

export function SavedReplaysDataTable({
  websiteId,
  renderFilters,
}: {
  websiteId: string;
  renderFilters?: () => ReactNode;
}) {
  const queryResult = useSavedReplaysQuery(websiteId);

  return (
    <DataGrid
      query={queryResult}
      allowPaging
      allowSearch
      allowCardView={false}
      renderFilters={renderFilters}
    >
      {({ data }) => {
        return <SavedReplaysTable websiteId={websiteId} data={data} />;
      }}
    </DataGrid>
  );
}
