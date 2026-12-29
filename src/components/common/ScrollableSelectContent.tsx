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

  // The SDK measures the space on the popup. Pass it to the nested scroll area.
  const height =
    maxHeight === undefined
      ? 'var(--select-max-height)'
      : `min(${typeof maxHeight === 'number' ? `${maxHeight}px` : maxHeight}, var(--select-max-height))`;

  return (
    <SelectContent
      {...props}
      style={
        {
          ...popupStyle,
          overflow: 'hidden',
          '--select-max-height': 'var(--available-height)',
        } as CSSProperties
      }
    >
      <OverlayScrollArea style={{ maxHeight: height }}>{children}</OverlayScrollArea>
    </SelectContent>
  );
}
