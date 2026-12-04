import { Box, ToggleGroup, ToggleGroupItem } from '@umami/react-zen';

export interface FilterButtonsProps {
  items: { id: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
  size?: 'sm' | 'default' | 'lg';
  /** Applied to each button, e.g. to set its text size. */
  itemClassName?: string;
}

export function FilterButtons({
  items,
  value,
  onChange,
  size,
  itemClassName,
}: FilterButtonsProps) {
  return (
    <Box>
      <ToggleGroup
        size={size}
        variant="outline"
        spacing={0}
        value={[value]}
        onValueChange={e => {
          const nextValue = e[0];

          if (nextValue) {
            onChange?.(nextValue);
          }
        }}
      >
        {items.map(({ id, label }) => (
          <ToggleGroupItem key={id} value={id} size={size} className={itemClassName}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Box>
  );
}
