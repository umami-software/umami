import { Column, cn, Text } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { useThemeMode } from '@/components/hooks/useThemeMode';
import { AccentColorPicker, BaseColorPicker } from '@/components/input/ColorSwatchPicker';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export interface ThemeMenuProps {
  className?: string;
}

/** Theme mode, base color, and accent color controls. Render inside a popover or submenu. */
export function ThemeMenu({ className }: ThemeMenuProps) {
  const { t, labels } = useMessages();
  const { mode, setThemeMode } = useThemeMode();

  return (
    <Column gap="4" className={cn('p-2', className)}>
      <Column gap="1.5">
        <Text size="xs" weight="medium" color="muted">
          {t(labels.theme)}
        </Text>
        <ThemeModeSelector
          aria-label={t(labels.theme)}
          fullWidth
          value={mode}
          onChange={setThemeMode}
        />
      </Column>
      <Column gap="1.5">
        <Text size="xs" weight="medium" color="muted">
          {t(labels.baseColor)}
        </Text>
        <BaseColorPicker />
      </Column>
      <Column gap="1.5">
        <Text size="xs" weight="medium" color="muted">
          {t(labels.accentColor)}
        </Text>
        <AccentColorPicker />
      </Column>
    </Column>
  );
}
