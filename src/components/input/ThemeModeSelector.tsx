import { useMessages } from '@/components/hooks';
import { Monitor, Moon, Sun } from '@/components/icons';
import { SegmentedControl, type SegmentedControlItem } from '@/components/input/SegmentedControl';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface ThemeModeSelectorProps {
  value?: ThemeMode;
  onChange: (value: ThemeMode) => void;
  includeSystem?: boolean;
  fullWidth?: boolean;
  'aria-label'?: string;
}

export function ThemeModeSelector({
  value,
  onChange,
  includeSystem = true,
  fullWidth,
  'aria-label': ariaLabel,
}: ThemeModeSelectorProps) {
  const { t, labels } = useMessages();

  const items: SegmentedControlItem<ThemeMode>[] = [
    ...(includeSystem
      ? [{ value: 'system' as const, label: t(labels.system), icon: <Monitor /> }]
      : []),
    { value: 'light', label: t(labels.light), icon: <Sun /> },
    { value: 'dark', label: t(labels.dark), icon: <Moon /> },
  ];

  return (
    <SegmentedControl<ThemeMode>
      size="sm"
      value={value ?? (includeSystem ? 'system' : 'light')}
      onChange={onChange}
      items={items}
      fullWidth={fullWidth}
      aria-label={ariaLabel}
    />
  );
}
