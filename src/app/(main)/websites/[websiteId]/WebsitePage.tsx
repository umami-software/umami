'use client';
import { Column, Row } from '@umami/react-zen';
import { useState } from 'react';
import { Panel } from '@/components/common/Panel';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { DialogButton } from '@/components/input/DialogButton';
import { UnitFilter } from '@/components/input/UnitFilter';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import type { AnnotationRange } from '@/lib/annotations';
import { CHART_TYPE_CONFIG } from '@/lib/constants';
import { getItem, setItem } from '@/lib/storage';
import { AnnotationsButton } from './annotations/AnnotationsButton';
import { AnnotationsModal } from './annotations/AnnotationsModal';
import { WebsiteChart } from './WebsiteChart';
import { WebsiteControls } from './WebsiteControls';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';
import { WebsitePanels } from './WebsitePanels';

export function WebsitePage({ websiteId }: { websiteId: string }) {
  const [annotationRange, setAnnotationRange] = useState<AnnotationRange | null>(null);
  const [chartType, setChartType] = useState<ChartType>(() =>
    getItem(CHART_TYPE_CONFIG) === 'line' ? 'line' : 'bar',
  );

  const handleChartTypeChange = (value: ChartType) => {
    setChartType(value);
    setItem(CHART_TYPE_CONFIG, value);
  };

  return (
    <Column gap>
      <WebsiteControls websiteId={websiteId} allowBounceFilter={true} />
      <WebsiteMetricsBar websiteId={websiteId} showChange={true} />
      <Panel minHeight="520px">
        <Row justifyContent="end" alignItems="center" gap="2">
          <UnitFilter />
          <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
        </Row>
        <WebsiteChart
          websiteId={websiteId}
          chartType={chartType}
          showAnnotations
          allowBarDrill
          onAnnotationMoreClick={setAnnotationRange}
          legendActions={<AnnotationsButton websiteId={websiteId} />}
        />
      </Panel>
      <WebsitePanels websiteId={websiteId} />
      <DialogButton
        open={!!annotationRange}
        onOpenChange={isOpen => !isOpen && setAnnotationRange(null)}
        title={null}
        width="800px"
      >
        {({ close }) =>
          annotationRange && (
            <AnnotationsModal
              websiteId={websiteId}
              range={annotationRange}
              onClose={() => {
                close();
                setAnnotationRange(null);
              }}
            />
          )
        }
      </DialogButton>
    </Column>
  );
}
