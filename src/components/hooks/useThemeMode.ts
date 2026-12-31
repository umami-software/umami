import { useTheme } from '@umami/react-zen';
import type { ThemeMode } from '@/components/input/ThemeModeSelector';
import { THEME_CONFIG } from '@/lib/constants';
import { onUserConfigChange, setUserConfig } from '@/store/user-config';

// react-zen saves the applied theme here; the user's choice is also saved to the user config.
const THEME_STORAGE_KEY = 'theme';

function applyThemeMode(mode: ThemeMode) {
  const { setTheme, initTheme } = useTheme.getState();

  if (mode === 'light' || mode === 'dark') {
    setTheme(mode);
  } else {
    // Preserve the unset preference while Zen listens for system appearance changes.
    localStorage.removeItem(THEME_STORAGE_KEY);
    initTheme(undefined, 'system');
  }
}

// Applies the theme saved to the user config, including when it loads from the server.
if (typeof window !== 'undefined') {
  onUserConfigChange(THEME_CONFIG, value => applyThemeMode(value || 'system'));
}

export function useThemeMode() {
  const mode = useTheme(state => state.mode);

  const setThemeMode = (mode: ThemeMode) => {
    applyThemeMode(mode);
    setUserConfig(THEME_CONFIG, mode === 'system' ? null : mode);
  };

  return { mode, setThemeMode };
}
