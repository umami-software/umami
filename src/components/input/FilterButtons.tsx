import { Box, ToggleGroup, ToggleGroupItem } from '@umami/react-zen';

export interface FilterButtonsProps {
  items: { id: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
  size?: 'sm' | 'default' | 'lg';
}

export function FilterButtons({ items, value, onChange, size }: FilterButtonsProps) {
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
          <ToggleGroupItem key={id} value={id} size={size}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </Box>
  );
}
