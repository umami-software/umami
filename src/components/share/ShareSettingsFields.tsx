import { Column, FieldLabel, FieldTitle, FormField, Row, Switch, Text } from '@umami/react-zen';
import { useMessages } from '@/components/hooks';
import { type ThemeMode, ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function ShareSettingsFields() {
  const { t, labels, messages } = useMessages();

  return (
    <Column gap="4">
      <FormField name="theme">
        {({ field }) => (
          <Row alignItems="center" justifyContent="space-between" gap="4" wrap="wrap">
            <Column gap="1" minWidth="180px" flexGrow={1} flexBasis="0">
              <FieldTitle>{t(labels.theme)}</FieldTitle>
              <Text size="sm" color="muted">
                {t(messages.shareThemeDescription)}
              </Text>
            </Column>
            <ThemeModeSelector
              value={(field.value as ThemeMode) || 'system'}
              aria-label={t(labels.theme)}
              onChange={field.onChange}
            />
          </Row>
        )}
      </FormField>
      <FormField name="allowFilter">
        {({ field, controlProps }) => (
          <Row alignItems="center" justifyContent="space-between" gap="4">
            <Column gap="1" minWidth="0" flexGrow={1} flexBasis="0">
              <FieldLabel htmlFor={controlProps.id}>{t(labels.filters)}</FieldLabel>
              <Text size="sm" color="muted">
                {t(messages.shareFiltersDescription)}
              </Text>
            </Column>
            <Switch id={controlProps.id} checked={!!field.value} onCheckedChange={field.onChange} />
          </Row>
        )}
      </FormField>
    </Column>
  );
}
