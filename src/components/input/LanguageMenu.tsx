import { MenuRadioGroup, MenuRadioItem, ScrollArea, Text } from '@umami/react-zen';
import { useLocale } from '@/components/hooks';
import { languages } from '@/lib/lang';

const languageItems = Object.keys(languages).map(key => ({
  value: key,
  label: languages[key].label,
}));

export interface LanguageMenuProps {
  onSelect?: (value: string) => void;
}

/** Language options. Render inside a `MenuContent` or `MenuSubContent`. */
export function LanguageMenu({ onSelect }: LanguageMenuProps) {
  const { locale, saveLocale } = useLocale();

  const handleSelect = (value: string) => {
    saveLocale(value);
    onSelect?.(value);
  };

  return (
    <ScrollArea style={{ height: 'min(300px, calc(var(--available-height, 300px) - 8px))' }}>
      <MenuRadioGroup value={locale} onValueChange={handleSelect}>
        {languageItems.map(({ value, label }) => (
          <MenuRadioItem key={value} value={value} closeOnSelect>
            <Text weight={value === locale ? 'bold' : undefined}>{label}</Text>
          </MenuRadioItem>
        ))}
      </MenuRadioGroup>
    </ScrollArea>
  );
}
