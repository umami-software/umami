'use client';
import { Column, Grid } from '@umami/react-zen';
import { PixelControls } from '@/app/(main)/pixels/[pixelId]/PixelControls';
import { PixelHeader } from '@/app/(main)/pixels/[pixelId]/PixelHeader';
import { PixelMetricsBar } from '@/app/(main)/pixels/[pixelId]/PixelMetricsBar';
import { PixelPanels } from '@/app/(main)/pixels/[pixelId]/PixelPanels';
import { PixelProvider } from '@/app/(main)/pixels/PixelProvider';
import { WebsiteChart } from '@/app/(main)/websites/[websiteId]/WebsiteChart';
import { SECTION_GAP } from '@/components/common/GridRow';
import { PageBody } from '@/components/common/PageBody';
import { Panel } from '@/components/common/Panel';

export function PixelPage({
  pixelId,
  showHeaderActions = true,
}: {
  pixelId: string;
  showHeaderActions?: boolean;
}) {
  return (
    <PixelProvider pixelId={pixelId}>
      <Grid width="100%" height="100%">
        <Column margin="2">
          <PageBody gap>
            <PixelHeader showActions={showHeaderActions} />
            <Column gap={SECTION_GAP}>
              <Column gap>
                <PixelControls pixelId={pixelId} />
                <PixelMetricsBar pixelId={pixelId} showChange={true} />
                <Panel>
                  <WebsiteChart websiteId={pixelId} allowBarDrill={true} />
                </Panel>
              </Column>
              <PixelPanels pixelId={pixelId} />
            </Column>
          </PageBody>
        </Column>
      </Grid>
    </PixelProvider>
  );
}
