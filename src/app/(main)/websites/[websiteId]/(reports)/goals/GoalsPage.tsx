'use client';
import { Column } from '@umami/react-zen';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { DataGrid } from '@/components/common/DataGrid';
import { useGoalsOverviewQuery, useShare } from '@/components/hooks';
import { GoalAddButton } from './GoalAddButton';
import { GoalModal } from './GoalExpandedView';
import { GoalsTable } from './GoalsTable';

export function GoalsPage({ websiteId }: { websiteId: string }) {
  // One request for the goals and all of their stats.
  const query = useGoalsOverviewQuery({ websiteId });
  const share = useShare();

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} />
      <DataGrid
        query={query}
        allowSearch
        allowPaging
        autoFocus={false}
        // Two cards per row: half the row less half the card gap, one per row on narrow screens.
        cardMinWidth="max(360px, calc(50% - var(--spacing) * 3))"
        renderActions={share ? undefined : () => <GoalAddButton websiteId={websiteId} />}
      >
        {({ data }) => <GoalsTable websiteId={websiteId} data={data} />}
      </DataGrid>
      <GoalModal websiteId={websiteId} />
    </Column>
  );
}
