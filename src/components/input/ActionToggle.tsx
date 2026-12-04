import { Icon, Text, ToggleGroup, ToggleGroupItem } from '@umami/react-zen';
import type { ReactNode } from 'react';
import { useMessages } from '@/components/hooks';
import { File } from '@/components/icons';
import { Lightning } from '@/components/svg';

export interface ActionToggleProps {
  value?: string;
  onValueChange?: (value: string) => void;
}

/** Picks what a goal or funnel step matches: a viewed page or a triggered event. */
export function ActionToggle({ value = 'path', onValueChange }: ActionToggleProps) {
  const { t, labels } = useMessages();

  const items: { value: string; label: string; icon: ReactNode }[] = [
    { value: 'path', label: t(labels.viewedPage), icon: <File /> },
    { value: 'event', label: t(labels.triggeredEvent), icon: <Lightning /> },
  ];

  return (
    <ToggleGroup
      value={[value]}
      onValueChange={values => {
        const next = values[0] as string | undefined;

        // Pressing the selected item would clear the group; keep an action selected.
        if (next) {
          onValueChange?.(next);
        }
      }}
    >
      {items.map(item => (
        <ToggleGroupItem key={item.value} value={item.value}>
          <Icon size="sm">{item.icon}</Icon>
          <Text>{item.label}</Text>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}
