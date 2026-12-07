import type { ReactNode } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useNavigation, useReplaysQuery } from '@/components/hooks';
import { DEFAULT_REPLAY_MIN_DURATION } from '@/components/input/FilterEditForm';
import { ReplaysTable } from './ReplaysTable';

export function ReplaysDataTable({
  websiteId,
  renderFilters,
}: {
  websiteId: string;
  renderFilters?: () => ReactNode;
}) {
  const { query } = useNavigation();
  const minDuration =
    typeof query.minDuration === 'string' && /^\d+$/.test(query.minDuration)
      ? query.minDuration
      : DEFAULT_REPLAY_MIN_DURATION;
  const queryResult = useReplaysQuery(websiteId, { minDuration });

  return (
    <DataGrid
      query={queryResult}
      allowPaging
      allowSearch
      allowCardView={false}
      renderFilters={renderFilters}
    >
      {({ data }) => {
        return <ReplaysTable websiteId={websiteId} data={data} />;
      }}
    </DataGrid>
  );
}
