'use client';
import { Column } from '@umami/react-zen';
import { useState } from 'react';
import { SECTION_GAP } from '@/components/common/GridRow';
import { useChartType } from '@/components/hooks';
import { ChartTypeToggle } from '@/components/input/ChartTypeToggle';
import { DialogButton } from '@/components/input/DialogButton';
import { UnitFilter } from '@/components/input/UnitFilter';
import { MetricsChartPanel } from '@/components/metrics/MetricsChartPanel';
import type { AnnotationRange } from '@/lib/annotations';
import { AnnotationsButton } from './annotations/AnnotationsButton';
import { AnnotationsModal } from './annotations/AnnotationsModal';
import { WebsiteChart } from './WebsiteChart';
import { WebsiteControls } from './WebsiteControls';
import { WebsiteMetricsBar } from './WebsiteMetricsBar';
import { WebsitePanels } from './WebsitePanels';

export function WebsitePage({ websiteId }: { websiteId: string }) {
  const [annotationRange, setAnnotationRange] = useState<AnnotationRange | null>(null);
  // Shared with every chart's bars/lines toggle.
  const [chartType, handleChartTypeChange] = useChartType();

  return (
    <Column gap={SECTION_GAP}>
      <Column gap>
        <WebsiteControls websiteId={websiteId} allowBounceFilter={true} />
        <MetricsChartPanel
          minHeight="520px"
          metrics={<WebsiteMetricsBar websiteId={websiteId} showChange={true} />}
          controls={
            <>
              <UnitFilter />
              <ChartTypeToggle value={chartType} onChange={handleChartTypeChange} />
            </>
          }
        >
          <WebsiteChart
            websiteId={websiteId}
            chartType={chartType}
            showAnnotations
            allowBarDrill
            onAnnotationMoreClick={setAnnotationRange}
            legendActions={<AnnotationsButton websiteId={websiteId} />}
          />
        </MetricsChartPanel>
      </Column>
      <WebsitePanels websiteId={websiteId} />
      <DialogButton
        open={!!annotationRange}
        onOpenChange={isOpen => !isOpen && setAnnotationRange(null)}
        title={null}
        width="800px"
        height="600px"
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
