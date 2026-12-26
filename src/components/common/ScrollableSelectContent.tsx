import { SelectContent } from '@umami/react-zen';
import type { ComponentProps, CSSProperties } from 'react';
import { OverlayScrollArea } from './OverlayScrollArea';

export type ScrollableSelectContentProps = Omit<ComponentProps<typeof SelectContent>, 'style'> & {
  style?: CSSProperties;
};

/**
 * A `SelectContent` whose items scroll in an `OverlayScrollArea` instead of with a native
 * scrollbar. Cap the list with `style.maxHeight`; it never grows past the space on screen.
 */
export function ScrollableSelectContent({
  style,
  children,
  ...props
}: ScrollableSelectContentProps) {
  const {
    maxHeight,
    overflow: _overflow,
    overflowX: _overflowX,
    overflowY: _overflowY,
    ...popupStyle
  } = style ?? {};

  // Base UI sets --available-height on the positioner: the room between the trigger and the
  // edge of the screen. The popup itself no longer scrolls, so the scroll area has to fit in it.
  const height =
    maxHeight === undefined
      ? 'var(--available-height)'
      : `min(${typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight}, var(--available-height))`;

  return (
    <SelectContent {...props} style={{ ...popupStyle, overflow: 'hidden' }}>
      <OverlayScrollArea style={{ maxHeight: height }}>{children}</OverlayScrollArea>
    </SelectContent>
  );
}
