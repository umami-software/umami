import { Column, type ColumnProps, Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { MetricsBarEmbeddedContext } from '@/components/metrics/MetricsBar';

export interface MetricsChartPanelProps extends Omit<ColumnProps, 'children'> {
  /** The metrics bar across the top. It draws only a bottom border, dividing it from the chart. */
  metrics?: ReactNode;
  /** Shown on the left of the row above the chart, such as a sample size. */
  info?: ReactNode;
  /** Chart controls, such as the unit and chart type toggles, on the right of the row above the chart. */
  controls?: ReactNode;
  /** The chart. */
  children?: ReactNode;
}

/** A metrics bar and the chart it summarizes, in one card. */
export function MetricsChartPanel({
  metrics,
  info,
  controls,
  children,
  minHeight,
  ...props
}: MetricsChartPanelProps) {
  return (
    <Column border borderRadius backgroundColor="card" {...props}>
      {metrics && (
        <MetricsBarEmbeddedContext.Provider value={true}>
          {metrics}
        </MetricsBarEmbeddedContext.Provider>
      )}
      <Column paddingY="6" paddingX={{ base: '3', md: '6' }} gap minHeight={minHeight}>
        {(info || controls) && (
          <Row justifyContent="space-between" alignItems="center" gap="2" wrap="wrap">
            <Row alignItems="center" gap="2">
              {info}
            </Row>
            <Row alignItems="center" justifyContent="end" gap="2" wrap="wrap">
              {controls}
            </Row>
          </Row>
        )}
        {children}
      </Column>
    </Column>
  );
}
