import {
  Button,
  Column,
  Icon,
  Row,
  Skeleton,
  Text,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import type { KeyboardEvent, ReactNode } from 'react';
import { useMessages } from '@/components/hooks';
import { Info } from '@/components/icons';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { useMetricsBarJoined } from '@/components/metrics/MetricsBar';
import { formatNumber } from '@/lib/format';
import styles from './MetricCard.module.css';

export interface MetricCardProps {
  value: number;
  previousValue?: number;
  change?: number;
  label?: string;
  tooltip?: ReactNode;
  reverseColors?: boolean;
  formatValue?: (n: any) => string;
  showLabel?: boolean;
  showChange?: boolean;
  /** Draw the card's own border and background. Defaults to off inside a joined `MetricsBar`, which provides them. */
  bordered?: boolean;
  /** Content shown under the value, such as a rating badge. */
  footer?: ReactNode;
  /** Makes the card selectable, e.g. to choose which metric a chart shows. */
  onClick?: () => void;
  selected?: boolean;
  /** Shows placeholders for the value and change, keeping the card's size. */
  loading?: boolean;
  /** De-emphasize the metric value (e.g. for zero or empty metrics). */
  muted?: boolean;
}

export const MetricCard = ({
  value = 0,
  change = 0,
  label,
  tooltip,
  reverseColors = false,
  formatValue = formatNumber,
  showLabel = true,
  showChange = false,
  bordered: borderedProp,
  footer,
  onClick,
  selected = false,
  loading = false,
  muted = false,
}: MetricCardProps) => {
  const { t, labels } = useMessages();
  const joined = useMetricsBarJoined();
  const bordered = borderedProp ?? !joined;
  const x = Number(value) || 0;
  const diff = x - change;
  const pct = diff !== 0 ? ((x - diff) / diff) * 100 : x !== 0 ? 100 : 0;
  const p = Number(pct) || 0;

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    }
  };

  return (
    <Column
      className={
        onClick
          ? [styles.clickable, bordered && styles.bordered, selected && styles.selected]
              .filter(Boolean)
              .join(' ')
          : undefined
      }
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-pressed={onClick ? selected : undefined}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
      justifyContent="center"
      paddingX="6"
      paddingY="4"
      borderRadius={bordered ? true : undefined}
      backgroundColor={bordered ? 'base' : undefined}
      border={bordered ? true : undefined}
      gap="2"
    >
      {showLabel && (
        <Row justifyContent="space-between" alignItems="center">
          <Text weight="medium" color="muted" wrap="nowrap">
            {label}
          </Text>
          {tooltip && (
            <span className={styles.tooltip}>
              <Tooltip type="description">
                <TooltipTrigger
                  render={<Button aria-label={t(labels.details)} size="sm" variant="ghost" />}
                >
                  <Icon size="sm">
                    <Info />
                  </Icon>
                </TooltipTrigger>
                <TooltipContent side="top">{tooltip}</TooltipContent>
              </Tooltip>
            </span>
          )}
        </Row>
      )}
      <Text
        size="4xl"
        weight="bold"
        wrap="nowrap"
        color={muted ? 'muted' : undefined}
        style={{ fontVariantNumeric: 'tabular-nums' }}
      >
        {loading ? (
          // Inline and 1em tall, so the line keeps the height the number would have.
          <Skeleton
            data-test="metric-skeleton"
            style={{
              display: 'inline-block',
              width: '4ch',
              height: '1em',
              verticalAlign: 'middle',
            }}
          />
        ) : (
          <div title={value?.toString()}>{formatValue(x)}</div>
        )}
      </Text>
      {showChange && loading && (
        <Skeleton style={{ width: '48px', height: '20px', borderRadius: '9999px' }} />
      )}
      {showChange && !loading && (
        <ChangeLabel value={change} title={formatValue(change)} reverseColors={reverseColors}>
          <div>{`${Math.abs(~~p)}%`}</div>
        </ChangeLabel>
      )}
      {footer}
    </Column>
  );
};
