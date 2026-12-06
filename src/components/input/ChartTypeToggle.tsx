import { useMessages } from '@/components/hooks';
import { ChartColumnBig, ChartLine } from '@/components/icons';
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
      iconOnly
      value={value}
      onChange={onChange}
      items={[
        { value: 'bar', label: t(labels.barChart), icon: <ChartColumnBig /> },
        { value: 'line', label: t(labels.lineChart), icon: <ChartLine /> },
      ]}
    />
  );
}
