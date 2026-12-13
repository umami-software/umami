'use client';
import { Column, Grid } from '@umami/react-zen';
import { LinkControls } from '@/app/(main)/links/[linkId]/LinkControls';
import { LinkHeader } from '@/app/(main)/links/[linkId]/LinkHeader';
import { LinkMetricsBar } from '@/app/(main)/links/[linkId]/LinkMetricsBar';
import { LinkPanels } from '@/app/(main)/links/[linkId]/LinkPanels';
import { LinkProvider } from '@/app/(main)/links/LinkProvider';
import { WebsiteChart } from '@/app/(main)/websites/[websiteId]/WebsiteChart';
import { SECTION_GAP } from '@/components/common/GridRow';
import { PageBody } from '@/components/common/PageBody';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';

export function LinkPage({
  linkId,
  showHeaderActions = true,
}: {
  linkId: string;
  showHeaderActions?: boolean;
}) {
  return (
    <LinkProvider linkId={linkId}>
      <Grid width="100%" height="100%">
        <Column margin="2">
          <PageBody gap>
            <LinkHeader showActions={showHeaderActions} />
            <Column gap={SECTION_GAP}>
              <Column gap>
                <LinkControls linkId={linkId} />
                <MetricsChartPanel metrics={<LinkMetricsBar linkId={linkId} showChange={true} />}>
                  <WebsiteChart websiteId={linkId} allowBarDrill={true} />
                </MetricsChartPanel>
              </Column>
              <LinkPanels linkId={linkId} />
            </Column>
          </PageBody>
        </Column>
      </Grid>
    </LinkProvider>
  );
}
