import type { ReactNode } from 'react';
import styles from './ChartTooltip.module.css';

/**
 * One row of Zen's ChartTooltipContent, for its `formatter` prop: Zen shows values with
 * toLocaleString, so rows that need their own value format (currency, durations) render this.
 */
export function ChartTooltipRow({
  color,
  label,
  value,
}: {
  color?: string;
  label?: ReactNode;
  value?: ReactNode;
}) {
  return (
    <>
      <div className={styles.indicator} style={{ backgroundColor: color }} />
      <div className={styles.details}>
        <span className={styles.label}>{label}</span>
        <span className={styles.value}>{value}</span>
      </div>
    </>
  );
}
