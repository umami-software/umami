import { afterEach, expect, test } from 'vitest';
import { useThemeColors } from '@/components/hooks/useThemeColors';
import { ACCENT_COLOR_CONFIG, BASE_COLOR_CONFIG } from '@/lib/constants';
import { getUserConfig, removeUserConfig } from '@/store/user-config';
import { render, screen } from '@/test/render';
import { AccentColorSetting } from './AccentColorSetting';
import { BaseColorSetting } from './BaseColorSetting';

function ThemeColorsProbe() {
  const { colors } = useThemeColors();

  return (
    <div>
      <span data-test="primary">{colors.theme.primary}</span>
      <span data-test="visitors-bg">{colors.chart.visitors.backgroundColor}</span>
      <span data-test="map-fill">{colors.map.fillColor}</span>
    </div>
  );
}

afterEach(() => {
  removeUserConfig(BASE_COLOR_CONFIG);
  removeUserConfig(ACCENT_COLOR_CONFIG);
  document.documentElement.removeAttribute('data-base-color');
  document.documentElement.removeAttribute('data-accent-palette');
  localStorage.clear();
});

test('selects a base color, applies it immediately, and saves to user config', async () => {
  const { user } = render(
    <>
      <BaseColorSetting />
      <ThemeColorsProbe />
    </>,
  );

  const neutralRadio = screen.getByRole('radio', { name: 'Neutral' });
  const zincRadio = screen.getByRole('radio', { name: 'Zinc' });
  const slateRadio = screen.getByRole('radio', { name: 'Slate' });

  expect(neutralRadio).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByTestId('map-fill')).toHaveTextContent('#fafafa');

  await user.click(slateRadio);

  expect(slateRadio).toHaveAttribute('aria-checked', 'true');
  expect(document.documentElement).toHaveAttribute('data-base-color', 'slate');
  expect(getUserConfig(BASE_COLOR_CONFIG)).toBe('slate');
  expect(screen.getByTestId('map-fill')).toHaveTextContent('#f8fafc');

  await user.click(zincRadio);
  expect(document.documentElement).toHaveAttribute('data-base-color', 'zinc');
  expect(getUserConfig(BASE_COLOR_CONFIG)).toBe('zinc');

  // Selecting the default resets the stored setting.
  await user.click(neutralRadio);
  expect(document.documentElement).toHaveAttribute('data-base-color', 'neutral');
  expect(getUserConfig(BASE_COLOR_CONFIG)).toBeUndefined();
});

test('selects an accent color, updates chart shades immediately, and saves to user config', async () => {
  const { user } = render(
    <>
      <AccentColorSetting />
      <ThemeColorsProbe />
    </>,
  );

  const blueRadio = screen.getByRole('radio', { name: 'Blue' });
  const pinkRadio = screen.getByRole('radio', { name: 'Pink' });
  const neutralRadio = screen.getByRole('radio', { name: 'Neutral' });

  expect(blueRadio).toHaveAttribute('aria-checked', 'true');
  expect(screen.getByTestId('primary')).toHaveTextContent('#2b7fff');

  await user.click(pinkRadio);

  expect(pinkRadio).toHaveAttribute('aria-checked', 'true');
  expect(document.documentElement).toHaveAttribute('data-accent-palette', 'pink');
  expect(getUserConfig(ACCENT_COLOR_CONFIG)).toBe('pink');
  expect(screen.getByTestId('primary')).toHaveTextContent('#f6339a');
  expect(screen.getByTestId('visitors-bg')).toHaveTextContent('rgba(246, 51, 154, 0.6)');

  // Neutral accent uses the active base color's contrast shade.
  await user.click(neutralRadio);

  expect(neutralRadio).toHaveAttribute('aria-checked', 'true');
  expect(document.documentElement).toHaveAttribute('data-accent-palette', 'base');
  expect(getUserConfig(ACCENT_COLOR_CONFIG)).toBe('neutral');
  expect(screen.getByTestId('primary')).toHaveTextContent('#171717');

  // Returning to default blue clears the stored setting.
  await user.click(blueRadio);
  expect(document.documentElement).toHaveAttribute('data-accent-palette', 'blue');
  expect(getUserConfig(ACCENT_COLOR_CONFIG)).toBeUndefined();
  expect(screen.getByTestId('primary')).toHaveTextContent('#2b7fff');
});
