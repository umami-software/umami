import { SegmentedControl } from '@/components/input/SegmentedControl';

export interface FilterButtonsProps {
  items: { id: string; label: string }[];
  value: string;
  onChange?: (value: string) => void;
  size?: 'sm' | 'default' | 'lg';
}

/** @deprecated Use SegmentedControl. Kept so the published components package does not break. */
export function FilterButtons({ items, value, onChange, size }: FilterButtonsProps) {
  return (
    <SegmentedControl
      items={items.map(({ id, label }) => ({ value: id, label }))}
      value={value}
      onChange={onChange}
      // SegmentedControl has no large size; it matches the 36px of buttons and inputs.
      size={size === 'lg' ? 'default' : size}
    />
  );
}
