'use client';
import { Column } from '@umami/react-zen';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { DataGrid } from '@/components/common/DataGrid';
import { useGoalsQuery, useNavigation } from '@/components/hooks';
import { GoalAddButton } from './GoalAddButton';
import { GoalModal } from './GoalExpandedView';
import { GoalsTable } from './GoalsTable';

export function GoalsPage({ websiteId }: { websiteId: string }) {
  const query = useGoalsQuery({ websiteId });
  const { pathname } = useNavigation();
  const isSharePage = pathname.includes('/share/');

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} />
      <DataGrid
        query={query}
        allowSearch
        allowPaging
        autoFocus={false}
        renderActions={isSharePage ? undefined : () => <GoalAddButton websiteId={websiteId} />}
      >
        {({ data }) => <GoalsTable websiteId={websiteId} data={data} />}
      </DataGrid>
      <GoalModal websiteId={websiteId} />
    </Column>
  );
}
