import type { ReactNode } from 'react';
import { DataGrid } from '@/components/common/DataGrid';
import { useNavigation, useReplaysQuery } from '@/components/hooks';
import { ReplayFilterButton } from './ReplayFilterButton';
import { ReplaysTable } from './ReplaysTable';

const DEFAULT_MIN_DURATION = 5;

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
      : String(DEFAULT_MIN_DURATION);
  const queryResult = useReplaysQuery(websiteId, { minDuration });

  return (
    <DataGrid
      query={queryResult}
      allowPaging
      allowSearch
      allowCardView={false}
      renderFilters={() => (
        <>
          <ReplayFilterButton />
          {renderFilters?.()}
        </>
      )}
    >
      {({ data }) => {
        return <ReplaysTable websiteId={websiteId} data={data} />;
      }}
    </DataGrid>
  );
}
