import { Row } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { useMobile } from '@/components/hooks';

export interface DataToolbarProps {
  /** The search field, on the left. */
  search?: ReactNode;
  /**
   * The controls on the right, in this order: filter buttons (ones that open a menu or dialog),
   * filter toggles (a SegmentedControl), display toggles (chart type, table or cards), then
   * action buttons. Use default-size controls so the row lines up with the 36px search field.
   */
  children?: ReactNode;
}

/**
 * The row above a table, list or chart: search on the left, controls on the right. On narrow
 * screens the controls wrap to their own row, aligned to the start.
 */
export function DataToolbar({ search, children }: DataToolbarProps) {
  const { isMobile } = useMobile();

  if (!search && !children) {
    return null;
  }

  return (
    <Row alignItems="center" wrap="wrap" gap>
      {search}
      {children && (
        <Row
          alignItems="center"
          gap
          wrap="wrap"
          style={
            isMobile ? { width: '100%', justifyContent: 'flex-start' } : { marginLeft: 'auto' }
          }
        >
          {children}
        </Row>
      )}
    </Row>
  );
}
