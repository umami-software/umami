import { useMessages } from '@/components/hooks';
import { Eye } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import { Lightning } from '@/components/svg';

export interface ActionToggleProps {
  value?: string;
  onValueChange?: (value: string) => void;
}

/** Picks what a goal or funnel step matches: a viewed page or a triggered event. */
export function ActionToggle({ value = 'path', onValueChange }: ActionToggleProps) {
  const { t, labels } = useMessages();

  return (
    <SegmentedControl
      value={value}
      onChange={onValueChange}
      items={[
        { value: 'path', label: t(labels.viewedPage), icon: <Eye /> },
        { value: 'event', label: t(labels.triggeredEvent), icon: <Lightning /> },
      ]}
    />
  );
}
