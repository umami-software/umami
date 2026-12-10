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
import {
  getUserConfig,
  onUserConfigChange,
  setUserConfig,
  useUserConfig,
} from '@/store/user-config';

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

  document.documentElement.setAttribute('data-accent-color', resolveAccentColor(value));
}

// Applies the saved base and accent colors on startup and whenever they change (including on server load).
if (typeof window !== 'undefined') {
  applyBaseColor(getUserConfig(BASE_COLOR_CONFIG));
  applyAccentColor(getUserConfig(ACCENT_COLOR_CONFIG));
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
  const { theme } = useTheme();
  const baseColor = resolveBaseColor(useUserConfig<string>(BASE_COLOR_CONFIG));
  const accentColor = resolveAccentColor(useUserConfig<string>(ACCENT_COLOR_CONFIG));
  const { colors } = useMemo(
    () => getThemeColors(theme, accentColor, baseColor),
    [theme, accentColor, baseColor],
  );

  return { theme, baseColor, accentColor, colors };
}
