'use client';
import { Column } from '@umami/react-zen';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { DataGrid } from '@/components/common/DataGrid';
import { useFunnelsOverviewQuery, useNavigation } from '@/components/hooks';
import { FunnelAddButton } from './FunnelAddButton';
import { FunnelModal } from './FunnelExpandedView';
import { FunnelsTable } from './FunnelsTable';

export function FunnelsPage({ websiteId }: { websiteId: string }) {
  // One request for the funnels and all of their stats.
  const query = useFunnelsOverviewQuery({ websiteId });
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
        // Funnel steps need more room than the default card.
        cardMinWidth="480px"
        renderActions={isSharePage ? undefined : () => <FunnelAddButton websiteId={websiteId} />}
      >
        {({ data }) => <FunnelsTable websiteId={websiteId} data={data} />}
      </DataGrid>
      <FunnelModal websiteId={websiteId} />
    </Column>
  );
}
