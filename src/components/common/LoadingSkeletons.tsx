import { Column, Grid, Row, Skeleton, Text } from '@umami/react-zen';
import type { CSSProperties } from 'react';
import { MetricsBar } from '@/components/metrics/MetricsBar';

// Varied widths so placeholder rows read as text rather than a solid block.
const WIDTHS = ['68%', '52%', '74%', '45%', '60%', '38%', '56%', '64%', '48%', '70%'];

function width(index: number, offset = 0) {
  return WIDTHS[(index + offset) % WIDTHS.length];
}

const line = (w: CSSProperties['width'], h: CSSProperties['height'] = 14): CSSProperties => ({
  width: w,
  height: h,
});

export interface ListSkeletonProps {
  rows?: number;
  /** Show a square in front of each row, for lists whose items carry an icon. */
  icon?: boolean;
}

/** Placeholder matching a `List` of `ListItem`s. */
export function ListSkeleton({ rows = 6, icon = false }: ListSkeletonProps) {
  return (
    <div
      aria-busy="true"
      data-test="list-skeleton"
      style={{ display: 'flex', flexDirection: 'column', padding: 4 }}
    >
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          style={{ display: 'flex', alignItems: 'center', gap: 8, height: 32, paddingLeft: 8 }}
        >
          {icon && <Skeleton style={{ width: 16, height: 16, borderRadius: 4, flexShrink: 0 }} />}
          <Skeleton style={line(`min(${width(index)}, 240px)`)} />
        </div>
      ))}
    </div>
  );
}

export interface TableSkeletonProps {
  rows?: number;
  columns?: number;
  /** Draw a header row above the body rows. */
  header?: boolean;
  /** Draw a heading-sized bar above the table. */
  title?: boolean;
}

/** Placeholder matching a `DataTable`: an optional header, then rows split by lines. */
export function TableSkeleton({
  rows = 5,
  columns = 3,
  header = true,
  title = false,
}: TableSkeletonProps) {
  const template = `minmax(0, 2fr) repeat(${Math.max(columns - 1, 0)}, minmax(0, 1fr))`;

  const renderRow = (rowIndex: number, isHeader = false) => (
    <Grid
      key={isHeader ? 'header' : rowIndex}
      columns={template}
      alignItems="center"
      gap="4"
      paddingX="2"
      border="bottom"
      style={{ height: isHeader ? 40 : 48 }}
    >
      {Array.from({ length: columns }, (_, columnIndex) => (
        <Row key={columnIndex} justifyContent={columnIndex === 0 ? 'flex-start' : 'flex-end'}>
          <Skeleton
            style={
              isHeader
                ? line(columnIndex === 0 ? 72 : 48, 12)
                : line(columnIndex === 0 ? width(rowIndex) : 40)
            }
          />
        </Row>
      ))}
    </Grid>
  );

  return (
    <Column aria-busy="true" data-test="table-skeleton" width="100%">
      {title && <Skeleton style={{ ...line(120, 20), marginBottom: 16 }} />}
      {header && renderRow(-1, true)}
      {Array.from({ length: rows }, (_, index) => renderRow(index))}
    </Column>
  );
}

export interface MetricsBarSkeletonProps {
  count?: number;
  /** Show the change pill under each value. */
  showChange?: boolean;
}

/** Placeholder matching a `MetricsBar` of `MetricCard`s. */
export function MetricsBarSkeleton({ count = 4, showChange = false }: MetricsBarSkeletonProps) {
  return (
    <MetricsBar aria-busy="true" data-test="metrics-bar-skeleton">
      {Array.from({ length: count }, (_, index) => (
        <Column key={index} justifyContent="center" paddingX="6" paddingY="4" gap="2">
          <Text weight="medium">
            <Skeleton style={{ ...line(width(index, 3)), maxWidth: 96, display: 'inline-block' }} />
          </Text>
          <Text size="4xl" weight="bold">
            <Skeleton
              style={{
                display: 'inline-block',
                width: '4ch',
                height: '1em',
                verticalAlign: 'middle',
              }}
            />
          </Text>
          {showChange && <Skeleton style={line(48, 20)} />}
        </Column>
      ))}
    </MetricsBar>
  );
}

export interface BlockSkeletonProps {
  height?: CSSProperties['height'];
  minHeight?: CSSProperties['minHeight'];
}

/** A single placeholder block, for charts and other content with no text structure. */
export function BlockSkeleton({ height = 300, minHeight }: BlockSkeletonProps) {
  return (
    <Skeleton
      aria-busy="true"
      data-test="block-skeleton"
      style={{ width: '100%', height, minHeight }}
    />
  );
}

/** Placeholder for a labelled progress bar with a percentage, as in goals and funnel steps. */
export function ProgressSkeleton() {
  return (
    <Column aria-busy="true" data-test="progress-skeleton" gap width="100%">
      <Row justifyContent="space-between" gap>
        <Skeleton style={line(110)} />
        <Skeleton style={line(100)} />
      </Row>
      <Row justifyContent="space-between" gap>
        <Skeleton style={line('min(220px, 50%)')} />
        <Skeleton style={line(80)} />
      </Row>
      <Row alignItems="center" gap="6">
        <Skeleton style={{ flex: 1, height: 8, borderRadius: 9999 }} />
        <Skeleton style={line(72, 36)} />
      </Row>
    </Column>
  );
}

/** Placeholder for numbered funnel steps: a circle beside each progress row. */
export function FunnelStepsSkeleton({ steps = 3 }: { steps?: number }) {
  return (
    <Column aria-busy="true" data-test="funnel-steps-skeleton" gap="6">
      {Array.from({ length: steps }, (_, index) => (
        <Grid key={index} columns="auto 1fr" gap="6">
          <Skeleton style={{ width: 40, height: 40, borderRadius: 9999 }} />
          <ProgressSkeleton />
        </Grid>
      ))}
    </Column>
  );
}

export interface TextSkeletonProps {
  lines?: number;
  /** Draw a heading-sized bar above the lines. */
  title?: boolean;
}

/** Generic placeholder: a few lines of text, optionally under a heading. */
export function TextSkeleton({ lines = 4, title = false }: TextSkeletonProps) {
  return (
    <Column aria-busy="true" data-test="text-skeleton" gap="3" width="100%">
      {title && <Skeleton style={line(160, 20)} />}
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} style={line(width(index))} />
      ))}
    </Column>
  );
}

/** Placeholder for form inputs with labels, laid out like a row of filter fields. */
export function InputsSkeleton({ count = 2 }: { count?: number }) {
  return (
    <Grid
      aria-busy="true"
      data-test="inputs-skeleton"
      columns={{ base: '1fr', md: 'repeat(auto-fill, minmax(300px, 1fr))' }}
      gap
      width="100%"
    >
      {Array.from({ length: count }, (_, index) => (
        <Column key={index} gap="2">
          <Skeleton style={line(72, 14)} />
          <Skeleton style={line('100%', 36)} />
        </Column>
      ))}
    </Grid>
  );
}

export interface FieldsSkeletonProps {
  count?: number;
  columns?: number;
}

/** Placeholder for label/value pairs laid out in a grid. */
export function FieldsSkeleton({ count = 6, columns = 2 }: FieldsSkeletonProps) {
  return (
    <Grid
      aria-busy="true"
      data-test="fields-skeleton"
      columns={`repeat(${columns}, minmax(0, 1fr))`}
      gap="5"
      width="100%"
    >
      {Array.from({ length: count }, (_, index) => (
        <Column key={index} gap="2">
          <Skeleton style={line(width(index, 2), 12)} />
          <Skeleton style={line(width(index, 5))} />
        </Column>
      ))}
    </Grid>
  );
}

/** Placeholder matching `FieldFilters`: a field list beside the match select, or an add button on phones. */
export function FieldFiltersSkeleton() {
  return (
    <Grid
      aria-busy="true"
      data-test="field-filters-skeleton"
      columns={{ base: '1fr', md: '180px 1fr' }}
      gapY="6"
    >
      <Row display={{ base: 'flex', md: 'none' }}>
        <Skeleton style={{ width: 32, height: 32, borderRadius: 8 }} />
      </Row>
      <Column display={{ base: 'none', md: 'flex' }} border="right" marginRight="6">
        <Column paddingRight="3">
          <ListSkeleton rows={8} />
        </Column>
      </Column>
      <Column gap="2">
        <Skeleton style={line(48)} />
        <Skeleton style={line(150, 36)} />
      </Column>
    </Grid>
  );
}
