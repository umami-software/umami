import {
  Icon,
  ToggleGroup,
  ToggleGroupItem,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@umami/react-zen';
import type { ReactNode } from 'react';
import { useMessages } from '@/components/hooks';
import { ChartColumnBig, ChartLine } from '@/components/icons';
import type { ChartType } from '@/components/metrics/PageviewsChart';

export interface ChartTypeToggleProps {
  value: ChartType;
  onChange: (value: ChartType) => void;
}

export function ChartTypeToggle({ value, onChange }: ChartTypeToggleProps) {
  const { t, labels } = useMessages();

  const items: { id: ChartType; label: string; icon: ReactNode }[] = [
    { id: 'bar', label: t(labels.barChart), icon: <ChartColumnBig /> },
    { id: 'line', label: t(labels.lineChart), icon: <ChartLine /> },
  ];

  return (
    <ToggleGroup
      value={[value]}
      onValueChange={values => {
        const nextValue = values[0] as ChartType | undefined;

        if (nextValue) {
          onChange(nextValue);
        }
      }}
    >
      {items.map(({ id, label, icon }) => (
        <Tooltip key={id}>
          {/* The item renders the trigger, not the other way round: the trigger's props would
              replace the item's data-slot, and the group's selected highlight looks for it. */}
          <ToggleGroupItem value={id} aria-label={label} render={<TooltipTrigger delay={0} />}>
            <Icon>{icon}</Icon>
          </ToggleGroupItem>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </ToggleGroup>
  );
}
