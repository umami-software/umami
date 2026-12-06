import { useMessages } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import type { ChartType } from '@/components/metrics/PageviewsChart';

export interface ChartTypeToggleProps {
  value: ChartType;
  onChange: (value: ChartType) => void;
}

export function ChartTypeToggle({ value, onChange }: ChartTypeToggleProps) {
  const { t, labels } = useMessages();

  return (
    <SegmentedControl
      size="sm"
      value={value}
      onChange={onChange}
      items={[
        { value: 'bar', label: t(labels.bar) },
        { value: 'line', label: t(labels.line) },
      ]}
    />
  );
}
