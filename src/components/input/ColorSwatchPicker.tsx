import { cn, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import type { CSSProperties } from 'react';

export interface ColorSwatchItem<T extends string = string> {
  value: T;
  label: string;
  /** CSS background value (solid color or gradient for split swatches). */
  color: string;
  /** Adds an inset border so light or split swatches stay defined against the card. */
  bordered?: boolean;
}

export interface ColorSwatchPickerProps<T extends string = string> {
  items: ColorSwatchItem<T>[];
  value: T;
  onChange?: (value: T) => void;
  /** Fixed number of columns per row (e.g. 9 for a 2x9 accent grid). Omit for a single row. */
  columns?: number;
  'aria-label'?: string;
  className?: string;
}

export function ColorSwatchPicker<T extends string = string>({
  items,
  value,
  onChange,
  columns,
  'aria-label': ariaLabel,
  className,
}: ColorSwatchPickerProps<T>) {
  const containerStyle: CSSProperties | undefined = columns
    ? { gridTemplateColumns: `repeat(${columns}, max-content)` }
    : undefined;

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      style={containerStyle}
      className={cn(
        columns ? 'grid gap-2.5 p-1' : 'flex flex-wrap items-center gap-2.5 p-1',
        className,
      )}
    >
      {items.map(item => {
        const selected = item.value === value;

        return (
          <Tooltip key={item.value}>
            <TooltipTrigger
              delay={0}
              render={
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={item.label}
                  onClick={() => onChange?.(item.value)}
                  style={{
                    background: item.color,
                    boxShadow: item.bordered ? 'inset 0 0 0 1px var(--border)' : undefined,
                  }}
                  className={cn(
                    'size-6 shrink-0 cursor-pointer rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-card',
                    selected && 'ring-2 ring-primary ring-offset-2 ring-offset-card',
                  )}
                />
              }
            />
            <TooltipContent>{item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </div>
  );
}
