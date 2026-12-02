'use client';
import { Column, Row } from '@umami/react-zen';
import { useState } from 'react';
import { WebsiteControls } from '@/app/(main)/websites/[websiteId]/WebsiteControls';
import {
  type WebsiteMetricId,
  WebsiteMetricsBar,
} from '@/app/(main)/websites/[websiteId]/WebsiteMetricsBar';
import { Panel } from '@/components/common/Panel';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { CompareChart } from './CompareChart';
import { CompareTables } from './CompareTables';

export function ComparePage({ websiteId }: { websiteId: string }) {
  const [metric, setMetric] = useState<WebsiteMetricId>('visitors');
  // Shares the overview chart's saved preference.
  const [chartType, setChartType] = useState<ChartType>(() =>
    getItem(CHART_TYPE_CONFIG) === 'line' ? 'line' : 'bar',
  );

  const handleChartTypeChange = (value: ChartType) => {
    setChartType(value);
    setItem(CHART_TYPE_CONFIG, value);
  };

  return (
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
      <CompareTables websiteId={websiteId} />
    </Column>
  );
}
