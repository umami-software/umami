import { cn, Tooltip, TooltipContent, TooltipTrigger } from '@umami/react-zen';
import type { CSSProperties } from 'react';
import { useMessages } from '@/components/hooks';
import { useAccentColor, useBaseColor } from '@/components/hooks/useThemeColors';
import { ACCENT_COLOR_HEX, BASE_COLOR_PALETTES } from '@/lib/colors';
import { ACCENT_COLORS, type AccentColor, BASE_COLORS, type BaseColor } from '@/lib/constants';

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

export const BASE_COLOR_ITEMS: ColorSwatchItem<BaseColor>[] = BASE_COLORS.map(color => ({
  value: color,
  label: `${color[0].toUpperCase()}${color.slice(1)}`,
  color: BASE_COLOR_PALETTES[color].swatch,
}));

export const ACCENT_COLOR_ITEMS: ColorSwatchItem<AccentColor>[] = ACCENT_COLORS.map(color =>
  color === 'neutral'
    ? {
        value: color,
        label: 'Neutral',
        color: 'linear-gradient(135deg, #000000 50%, #ffffff 50%)',
        bordered: true,
      }
    : {
        value: color,
        label: `${color[0].toUpperCase()}${color.slice(1)}`,
        color: ACCENT_COLOR_HEX[color],
      },
);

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
              render={
                <button
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  aria-label={item.label}
                  onClick={() => onChange?.(item.value)}
                  style={{
                    background: item.color,
                    boxShadow: item.bordered ? 'inset 0 0 0 1px var(--border-default)' : undefined,
                  }}
                  className={cn(
                    'size-6 shrink-0 cursor-pointer rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-(--surface-card)',
                    selected && 'ring-2 ring-accent ring-offset-2 ring-offset-(--surface-card)',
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

export function BaseColorPicker({ className }: { className?: string }) {
  const { t, labels } = useMessages();
  const { baseColor, setBaseColor } = useBaseColor();

  return (
    <ColorSwatchPicker
      aria-label={t(labels.baseColor)}
      items={BASE_COLOR_ITEMS}
      value={baseColor}
      onChange={setBaseColor}
      className={className}
    />
  );
}

export function AccentColorPicker({ className }: { className?: string }) {
  const { t, labels } = useMessages();
  const { accentColor, setAccentColor } = useAccentColor();

  return (
    <ColorSwatchPicker
      aria-label={t(labels.accentColor)}
      items={ACCENT_COLOR_ITEMS}
      value={accentColor}
      onChange={setAccentColor}
      columns={9}
      className={className}
    />
  );
}
