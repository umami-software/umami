import { useSystemTheme, useThemeMode } from '@/components/hooks/useThemeMode';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function ThemeSetting() {
  const { mode, setThemeMode } = useThemeMode();
  useSystemTheme();

  return <ThemeModeSelector value={mode} onChange={setThemeMode} />;
}
