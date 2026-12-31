import { Progress, Row, Text } from '@umami/react-zen';
import type { ReactNode } from 'react';
import tableStyles from '@/components/metrics/MetricsTable.module.css';

const BAR_WIDTH = 160;
const VALUE_MIN_WIDTH = 64;

/** A short bar for a share (0–100) of the total, drawn beside its formatted value (`children`). */
export function PercentageBar({ value, children }: { value: number; children: ReactNode }) {
  return (
    <Row alignItems="center" justifyContent="flex-end" gap="3" minWidth="0" width="100%">
      <Progress
        aria-hidden="true"
        value={value}
        min={0}
        max={100}
        style={{ width: BAR_WIDTH, minWidth: 0, flexShrink: 1 }}
      />
      {/* A minimum width keeps the bars lined up across rows with values of different lengths. */}
      <Text
        align="right"
        style={{ flexShrink: 0, fontVariantNumeric: 'tabular-nums', minWidth: VALUE_MIN_WIDTH }}
      >
        {children}
      </Text>
    </Row>
  );
}

const PROGRESS_BAR_WIDTH = 80;
const PROGRESS_VALUE_MIN_WIDTH = 40;

/**
 * A share of the total (0–100) as a short bar followed by a muted percentage, for a table cell that
 * sits before the value it describes.
 */
export function PercentageProgress({
  value,
  showBar = true,
}: {
  value: number;
  showBar?: boolean;
}) {
  return (
    <Row alignItems="center" justifyContent="flex-end" gap="3" minWidth="0" width="100%">
      {showBar && (
        <Progress
          aria-hidden="true"
          value={value}
          min={0}
          max={100}
          style={{ width: PROGRESS_BAR_WIDTH, minWidth: 0, flexShrink: 1 }}
        />
      )}
      {/* A minimum width keeps the bars lined up across rows with percentages of different lengths. */}
      <Text
        color="muted"
        align="right"
        wrap="nowrap"
        style={{
          flexShrink: 0,
          fontVariantNumeric: 'tabular-nums',
          minWidth: PROGRESS_VALUE_MIN_WIDTH,
        }}
      >
        {`${Math.round(value)}%`}
      </Text>
    </Row>
  );
}

/**
 * A rate (0–100) as a short bar followed by its formatted value (`children`), sized like the bars in
 * the metric tables (PercentageProgress). The value is left aligned so it sits right after the bar.
 */
export function RateBar({ value, children }: { value: number; children: ReactNode }) {
  return (
    <Row alignItems="center" justifyContent="flex-end" gap="3" minWidth="0" width="100%">
      <Progress
        aria-hidden="true"
        value={value}
        min={0}
        max={100}
        style={{ width: PROGRESS_BAR_WIDTH, minWidth: 0, flexShrink: 1 }}
      />
      {/* A minimum width keeps the bars lined up across rows with values of different lengths. */}
      <Text
        align="left"
        wrap="nowrap"
        style={{
          flexShrink: 0,
          fontVariantNumeric: 'tabular-nums',
          minWidth: PROGRESS_VALUE_MIN_WIDTH,
        }}
      >
        {children}
      </Text>
    </Row>
  );
}

/**
 * A share of the total as a muted percentage after a separator, shown after the value in a table
 * row. Matches the percentage column of the metric lists (ListTable).
 */
export function PercentageText({ value }: { value: number }) {
  return (
    <Row alignItems="center" border="left" borderColor="input" paddingLeft="3" width="100%">
      <Text color="muted" wrap="nowrap" className={tableStyles.number}>
        {`${Math.round(value)}%`}
      </Text>
    </Row>
  );
}
