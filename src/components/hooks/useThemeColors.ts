'use client';
import { useTheme } from '@umami/react-zen';
import { useEffect, useMemo } from 'react';
import { getThemeColors, resolveAccentColor, resolveBaseColor } from '@/lib/colors';
import {
  ACCENT_COLOR_CONFIG,
  type AccentColor,
  BASE_COLOR_CONFIG,
  type BaseColor,
  DEFAULT_ACCENT_COLOR,
  DEFAULT_BASE_COLOR,
} from '@/lib/constants';
import { onUserConfigChange, setUserConfig, useUserConfig } from '@/store/user-config';

export function applyBaseColor(value: unknown) {
  if (typeof document === 'undefined') {
    return;
  }

  document.documentElement.setAttribute('data-base-color', resolveBaseColor(value));
}

export function applyAccentColor(value: unknown) {
  if (typeof document === 'undefined') {
    return;
  }

  const accent = resolveAccentColor(value);
  useTheme.getState().initAccentPalette(accent === 'neutral' ? 'base' : accent);
}

// Applies saved base and accent colors whenever they change (including when loaded from the server).
// Initial DOM application happens in useInitThemeColors after hydration to avoid mutating <html> early.
if (typeof window !== 'undefined') {
  onUserConfigChange(BASE_COLOR_CONFIG, applyBaseColor);
  onUserConfigChange(ACCENT_COLOR_CONFIG, applyAccentColor);
}

export function useInitThemeColors() {
  const baseColor = useUserConfig<string>(BASE_COLOR_CONFIG);
  const accentColor = useUserConfig<string>(ACCENT_COLOR_CONFIG);

  useEffect(() => {
    applyBaseColor(baseColor);
  }, [baseColor]);

  useEffect(() => {
    applyAccentColor(accentColor);
  }, [accentColor]);
}

export function useBaseColor() {
  const baseColor = resolveBaseColor(useUserConfig<string>(BASE_COLOR_CONFIG));

  const setBaseColor = (color: BaseColor) => {
    applyBaseColor(color);
    setUserConfig(BASE_COLOR_CONFIG, color === DEFAULT_BASE_COLOR ? null : color);
  };

  return { baseColor, setBaseColor };
}

export function useAccentColor() {
  const accentColor = resolveAccentColor(useUserConfig<string>(ACCENT_COLOR_CONFIG));

  const setAccentColor = (color: AccentColor) => {
    applyAccentColor(color);
    setUserConfig(ACCENT_COLOR_CONFIG, color === DEFAULT_ACCENT_COLOR ? null : color);
  };

  return { accentColor, setAccentColor };
}

export function useThemeColors() {
  const theme = useTheme(state => state.theme);
  const baseColor = resolveBaseColor(useUserConfig<string>(BASE_COLOR_CONFIG));
  const accentColor = resolveAccentColor(useUserConfig<string>(ACCENT_COLOR_CONFIG));
  const { colors } = useMemo(
    () => getThemeColors(theme, accentColor, baseColor),
    [theme, accentColor, baseColor],
  );

  return { theme, baseColor, accentColor, colors };
}
