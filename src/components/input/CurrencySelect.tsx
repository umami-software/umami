import { Field, FieldLabel, SearchSelect, Text } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { CURRENCIES } from '@/lib/constants';

const formatCurrency = ({ id, name }: { id: string; name: string }) => `${id} — ${name}`;

export function CurrencySelect({
  value,
  onChange,
}: {
  value?: string;
  onChange?: (value: string) => void;
}) {
  const { t, labels, messages } = useMessages();
  const selected = CURRENCIES.find(({ id }) => id === value);

  const items = CURRENCIES.map(currency => ({ id: currency.id, name: formatCurrency(currency) }));

  return (
    <Field>
      <FieldLabel>{t(labels.currency)}</FieldLabel>
      <SearchSelect
        value={value ?? null}
        items={items}
        onValueChange={onChange}
        maxHeight={480}
        searchPlaceholder={t(labels.search)}
        emptyMessage={t(messages.noResultsFound)}
        renderValue={<Text truncate>{selected ? formatCurrency(selected) : value}</Text>}
        triggerProps={{
          'aria-label': t(labels.currency),
          style: { width: '100%', justifyContent: 'space-between' },
        }}
      />
    </Field>
  );
}
