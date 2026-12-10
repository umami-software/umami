import { Column, cn, Text } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { useThemeMode } from '@/components/hooks/useThemeMode';
import { Monitor, Moon, Sun } from '@/components/icons';
import { AccentColorPicker, BaseColorPicker } from '@/components/input/ColorSwatchPicker';
import { SegmentedControl } from '@/components/input/SegmentedControl';
import type { ThemeMode } from '@/components/input/ThemeModeSelector';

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
        <SegmentedControl<ThemeMode>
          aria-label={t(labels.theme)}
          fullWidth
          value={mode}
          onChange={setThemeMode}
          items={[
            { value: 'system', label: t(labels.system), icon: <Monitor /> },
            { value: 'light', label: t(labels.light), icon: <Sun /> },
            { value: 'dark', label: t(labels.dark), icon: <Moon /> },
          ]}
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
