import type { ReactNode } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useNavigation, useReplaysQuery } from '@/components/hooks';
import { getReplayMinDuration } from '@/lib/filter-set';
import { ReplaysTable } from './ReplaysTable';

export function ReplaysDataTable({
  websiteId,
  renderFilters,
}: {
  websiteId: string;
  renderFilters?: () => ReactNode;
}) {
  const { query } = useNavigation();
  const minDuration = getReplayMinDuration(query.minDuration) || '0';
  const queryResult = useReplaysQuery(websiteId, { minDuration });

  return (
    <DataGrid query={queryResult} allowPaging allowSearch renderFilters={renderFilters}>
      {({ data }) => {
        return <ReplaysTable websiteId={websiteId} data={data} />;
      }}
    </DataGrid>
  );
}
