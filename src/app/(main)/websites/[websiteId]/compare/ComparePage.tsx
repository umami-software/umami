'use client';
import { Column, Row } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import {
  type WebsiteMetricId,
  WebsiteMetricsBar,
} from '@/app/(main)/websites/[websiteId]/WebsiteMetricsBar';
import { SECTION_GAP } from '@/components/common/GridRow';
import { Panel } from '@/components/common/Panel';
import { useChartType } from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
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
        <WebsiteMetricsBar
          websiteId={websiteId}
          compareMode={true}
          showChange={true}
          selectedMetric={metric}
          onMetricClick={setMetric}
        />
        <Panel minHeight="520px">
          <Row justifyContent="end" alignItems="center">
            <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
          </Row>
          <CompareChart websiteId={websiteId} metric={metric} chartType={chartType} />
        </Panel>
      </Column>
      <CompareTables websiteId={websiteId} />
    </Column>
  );
}
