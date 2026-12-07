import { useMessages } from '@/components/hooks';
import { useSystemTheme, useThemeMode } from '@/components/hooks/useThemeMode';
import { Monitor, Moon, Sun } from '@/components/icons';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import type { ThemeMode } from '@/components/input/ThemeModeSelector';

export function ThemeSetting() {
  const { t, labels } = useMessages();
  const { mode, setThemeMode } = useThemeMode();
  useSystemTheme();

  return (
    <SegmentedControl<ThemeMode>
      value={mode}
      onChange={setThemeMode}
      items={[
        { value: 'system', label: t(labels.system), icon: <Monitor /> },
        { value: 'light', label: t(labels.light), icon: <Sun /> },
        { value: 'dark', label: t(labels.dark), icon: <Moon /> },
      ]}
    />
  );
}
