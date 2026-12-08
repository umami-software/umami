import { useMessages } from '@/components/hooks';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import type { ChartType } from '@/components/metrics/PageviewsChart';
import { ChartBars, ChartLine } from '@/components/svg';

export interface ChartTypeToggleProps {
  value: ChartType;
  onChange: (value: ChartType) => void;
}

export function ChartTypeToggle({ value, onChange }: ChartTypeToggleProps) {
  const { t, labels } = useMessages();

  return (
    <SegmentedControl
      size="sm"
      iconOnly
      value={value}
      onChange={onChange}
      items={[
        { value: 'bar', label: t(labels.bar), icon: <ChartBars /> },
        { value: 'line', label: t(labels.line), icon: <ChartLine /> },
      ]}
    />
  );
}
