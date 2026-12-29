import { Button, Row, SearchSelect, type SearchSelectItem, Text } from '@umami/react-zen';
import { useLocale, useMessages } from '@/components/hooks';
import { DEFAULT_LOCALE } from '@/lib/constants';
import { languages } from '@/lib/lang';

const items = Object.keys(languages).map(id => ({ id, name: languages[id].label }));

const filterLanguage = ({ id, name }: SearchSelectItem, search: string) =>
  `${id} ${name}`.toLowerCase().includes(search.toLowerCase());

export function LanguageSetting() {
  const { t, labels, messages } = useMessages();
  const { locale, saveLocale } = useLocale();

  const handleReset = () => saveLocale(DEFAULT_LOCALE);

  return (
    <Row gap wrap="wrap">
      <SearchSelect
        value={locale}
        items={items}
        filter={filterLanguage}
        onValueChange={val => saveLocale(val)}
        maxHeight={480}
        searchPlaceholder={t(labels.search)}
        emptyMessage={t(messages.noResultsFound)}
        renderValue={<Text truncate>{languages[locale]?.label ?? locale}</Text>}
        triggerProps={{
          'aria-label': t(labels.language),
          className: 'justify-between',
          style: { minWidth: '250px' },
        }}
      />
      <Button variant="outline" onClick={handleReset}>
        {t(labels.reset)}
      </Button>
    </Row>
  );
}
