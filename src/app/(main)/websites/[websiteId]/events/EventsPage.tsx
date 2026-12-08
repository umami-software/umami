'use client';
import { Column } from '@umami/react-zen';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import { SECTION_GAP } from '@/components/common/GridRow';
import { EventsChart } from '@/components/metrics/EventsChart';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { EventCountsTable } from './EventCountsTable';
import { EventsMetricsBar } from './EventsMetricsBar';

export function EventsPage({ websiteId }: { websiteId: string }) {
  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <WebsiteControls websiteId={websiteId} />
        <MetricsChartPanel metrics={<EventsMetricsBar websiteId={websiteId} />}>
          <EventsChart websiteId={websiteId} limit={50} allowBarDrill={true} />
        </MetricsChartPanel>
      </Column>
      <EventCountsTable websiteId={websiteId} limit={50} />
    </Column>
  );
}
