import { useTheme } from '@umami/react-zen';
import { useEffect, useState } from 'react';
import type { ThemeMode } from '@/components/input/ThemeModeSelector';
import { THEME_CONFIG } from '@/lib/constants';
import { onUserConfigChange, setUserConfig } from '@/store/user-config';

// react-zen saves the applied theme here; the user's choice is also saved to the user config.
const THEME_STORAGE_KEY = 'theme';
const DARK_SCHEME_QUERY = '(prefers-color-scheme: dark)';

function getThemeMode(): ThemeMode {
  const stored = localStorage.getItem(THEME_STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'system';
}

function applyThemeMode(mode: ThemeMode) {
  const { theme, setTheme, initTheme } = useTheme.getState();

  if (mode === 'light' || mode === 'dark') {
    if (theme !== mode || getThemeMode() !== mode) {
      setTheme(mode);
    }
  } else {
    localStorage.removeItem(THEME_STORAGE_KEY);
    initTheme(undefined, 'system');
  }
}

// Applies the theme saved to the user config, including when it loads from the server.
if (typeof window !== 'undefined') {
  onUserConfigChange(THEME_CONFIG, value => applyThemeMode(value || 'system'));
}

export function useThemeMode() {
  // Changing the preference can leave the resolved theme unchanged.
  const themeState = useTheme();
  const [mode, setMode] = useState<ThemeMode>('system');

  useEffect(() => {
    setMode(getThemeMode());
  }, [themeState]);

  const setThemeMode = (mode: ThemeMode) => {
    applyThemeMode(mode);
    setUserConfig(THEME_CONFIG, mode === 'system' ? null : mode);
  };

  return { mode, setThemeMode };
}

export function useSystemTheme() {
  useEffect(() => {
    const query = window.matchMedia(DARK_SCHEME_QUERY);
    const applySystemTheme = () => {
      const { theme, initTheme } = useTheme.getState();

      if (getThemeMode() === 'system' && theme !== (query.matches ? 'dark' : 'light')) {
        initTheme(undefined, 'system');
      }
    };

    query.addEventListener('change', applySystemTheme);
    return () => query.removeEventListener('change', applySystemTheme);
  }, []);
}
