'use client';
import { Column } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import {
  type WebsiteMetricId,
  WebsiteMetricsBar,
} from '@/app/(main)/websites/[websiteId]/WebsiteMetricsBar';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useChartType } from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import { CompareChart } from './CompareChart';
import { CompareTables } from './CompareTables';

export function ComparePage({ websiteId }: { websiteId: string }) {
  const [metric, setMetric] = useState<WebsiteMetricId>('visitors');
  // Shared with every chart's bars/lines toggle.
  const [chartType, handleChartTypeChange] = useChartType();

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <WebsiteControls websiteId={websiteId} allowCompare={true} />
        <MetricsChartPanel
          minHeight="520px"
          metrics={
            <WebsiteMetricsBar
              websiteId={websiteId}
              compareMode={true}
              showChange={true}
              selectedMetric={metric}
              onMetricClick={setMetric}
            />
          }
          controls={<ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />}
        >
          <CompareChart websiteId={websiteId} metric={metric} chartType={chartType} />
        </MetricsChartPanel>
      </Column>
      <CompareTables websiteId={websiteId} />
    </Column>
  );
}
