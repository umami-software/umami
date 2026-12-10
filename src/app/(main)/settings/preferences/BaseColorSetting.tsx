import { useBaseColor, useMessages } from '@/components/hooks';
import { type ColorSwatchItem, ColorSwatchPicker } from '@/components/input/ColorSwatchPicker';
import { BASE_COLOR_PALETTES } from '@/lib/colors';
import { BASE_COLORS, type BaseColor } from '@/lib/constants';

const ITEMS: ColorSwatchItem<BaseColor>[] = BASE_COLORS.map(color => ({
  value: color,
  label: `${color[0].toUpperCase()}${color.slice(1)}`,
  color: BASE_COLOR_PALETTES[color].swatch,
}));

export function BaseColorSetting() {
  const { t, labels } = useMessages();
  const { baseColor, setBaseColor } = useBaseColor();

  return (
    <ColorSwatchPicker
      aria-label={t(labels.baseColor)}
      items={ITEMS}
      value={baseColor}
      onChange={setBaseColor}
    />
  );
}
