import { useAccentColor, useMessages } from '@/components/hooks';
import { type ColorSwatchItem, ColorSwatchPicker } from '@/components/input/ColorSwatchPicker';
import { ACCENT_COLOR_HEX } from '@/lib/colors';
import { ACCENT_COLORS, type AccentColor } from '@/lib/constants';

const ITEMS: ColorSwatchItem<AccentColor>[] = ACCENT_COLORS.map(color =>
  color === 'neutral'
    ? {
        value: color,
        label: 'Neutral',
        color: 'linear-gradient(135deg, #000000 50%, #ffffff 50%)',
        bordered: true,
      }
    : {
        value: color,
        label: `${color[0].toUpperCase()}${color.slice(1)}`,
        color: ACCENT_COLOR_HEX[color],
      },
);

export function AccentColorSetting() {
  const { t, labels } = useMessages();
  const { accentColor, setAccentColor } = useAccentColor();

  return (
    <ColorSwatchPicker
      aria-label={t(labels.accentColor)}
      items={ITEMS}
      value={accentColor}
      onChange={setAccentColor}
      columns={9}
    />
  );
}
