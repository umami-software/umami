import { Button, Row, SearchSelect, Text } from '@umami/react-zen';
import { useMessages, useTimezone } from '@/components/hooks';
import { getTimezone } from '@/lib/date';

const timezones = Intl.supportedValuesOf('timeZone').map(id => ({ id, name: id }));

export function TimezoneSetting() {
  const { t, labels, messages } = useMessages();
  const { timezone, saveTimezone } = useTimezone();

  const handleReset = () => saveTimezone(getTimezone());

  return (
    <Row gap wrap="wrap">
      <SearchSelect
        value={timezone}
        items={timezones}
        onValueChange={value => saveTimezone(value)}
        maxHeight={480}
        searchPlaceholder={t(labels.search)}
        emptyMessage={t(messages.noResultsFound)}
        renderValue={<Text truncate>{timezone}</Text>}
        triggerProps={{
          'aria-label': t(labels.timezone),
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
