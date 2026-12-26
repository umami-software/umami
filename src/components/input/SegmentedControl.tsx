import {
  cn,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import type { ReactNode } from 'react';

export interface SegmentedControlItem<T extends string = string> {
  value: T;
  label: string;
  /** A bare svg; the control sizes it. Give every item an icon or none of them. */
  icon?: ReactNode;
}

export interface SegmentedControlProps<T extends string = string> {
  items: SegmentedControlItem<T>[];
  value: T;
  onChange?: (value: T) => void;
  /**
   * Match the row the control sits in: `default` (36px) beside buttons and inputs, in toolbars
   * and forms; `sm` (32px) only beside a panel heading.
   */
  size?: 'sm' | 'default';
  /** Show only the icons, with each label as a tooltip. For display toggles such as chart type. */
  iconOnly?: boolean;
  /** Stretch across the container and divide space evenly across items. */
  fullWidth?: boolean;
  'aria-label'?: string;
  className?: string;
}

/**
 * Picks one of a few options that change what is already on screen: a filter, a metric, a mode,
 * a chart type, or a form value. To switch between sections with their own content, use Tabs.
 * Over five options, use a Select.
 */
export function SegmentedControl<T extends string = string>({
  items,
  value,
  onChange,
  size = 'default',
  iconOnly,
  fullWidth,
  'aria-label': ariaLabel,
  className,
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroup
      size={size}
      value={[value]}
      aria-label={ariaLabel}
      // Sized to its options by default so form fields do not stretch it; opt in with `fullWidth`.
      className={cn(fullWidth ? 'flex w-full!' : 'w-fit!', className)}
      onValueChange={values => {
        const next = values[0] as T | undefined;

        // Pressing the selected item would clear the group; keep an option selected.
        if (next) {
          onChange?.(next);
        }
      }}
    >
      {items.map(({ value: itemValue, label, icon }) =>
        iconOnly ? (
          <Tooltip key={itemValue}>
            {/* The item renders the trigger, not the other way round: the trigger's props would
                replace the item's data-slot, and the group's selected highlight looks for it. */}
            <ToggleGroupItem
              value={itemValue}
              aria-label={label}
              className={fullWidth ? 'flex-1' : undefined}
              render={<TooltipTrigger delay={0} />}
            >
              {icon}
            </ToggleGroupItem>
            <TooltipContent>{label}</TooltipContent>
          </Tooltip>
        ) : (
          <ToggleGroupItem
            key={itemValue}
            value={itemValue}
            className={fullWidth ? 'flex-1' : undefined}
          >
            {icon}
            {label}
          </ToggleGroupItem>
        ),
      )}
    </ToggleGroup>
  );
}
