import {
  Column,
  Grid,
  List,
  ListItem,
  ListSection,
  Row,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  Text,
} from '@umami/react-zen';
import type { ReactNode } from 'react';
import { Favicon } from '@/components/common/Favicon';
import { TypeIcon } from '@/components/common/TypeIcon';
import { useFormat, useMessages, useMobile } from '@/components/hooks';
import type { BreakdownField } from '@/lib/constants';

const GROUPS: {
  key: 'environment' | 'location' | 'sources' | 'other';
  fields: BreakdownField[];
}[] = [
  { key: 'environment', fields: ['device', 'browser', 'os', 'screen', 'language'] },
  { key: 'location', fields: ['country', 'region', 'city'] },
  { key: 'sources', fields: ['referrer', 'utmSource', 'utmMedium', 'utmCampaign'] },
  { key: 'other', fields: ['hostname'] },
];

const ICON_TYPES = ['browser', 'country', 'device', 'os'] as const;

/** Labels for the breakdown fields, also used as the breakdown table's first column header. */
export function useBreakdownFieldLabels(): Record<BreakdownField, string> {
  const { t, labels } = useMessages();

  return {
    device: t(labels.device),
    browser: t(labels.browser),
    os: t(labels.os),
    screen: t(labels.screen),
    language: t(labels.language),
    country: t(labels.country),
    region: t(labels.region),
    city: t(labels.city),
    referrer: t(labels.referrer),
    hostname: t(labels.hostname),
    utmSource: t(labels.utmSource),
    utmMedium: t(labels.utmMedium),
    utmCampaign: t(labels.utmCampaign),
  };
}

/**
 * The fields to break a goal or funnel down by in a nav on the left, and the selected field's table
 * on the right. Phones get a select above the table instead, since a side nav does not fit.
 */
export function BreakdownNav({
  field,
  onChange,
  children,
}: {
  field: BreakdownField;
  onChange: (field: BreakdownField) => void;
  children: ReactNode;
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const fieldLabels = useBreakdownFieldLabels();
  const groupLabels = {
    environment: t(labels.environment),
    location: t(labels.location),
    sources: t(labels.sources),
    other: t(labels.other),
  };

  if (isMobile) {
    const items = GROUPS.flatMap(({ fields }) =>
      fields.map(name => ({ value: name, label: fieldLabels[name] })),
    );

    return (
      <Column gap flexGrow={1}>
        <Row>
          <Select
            items={items}
            value={field}
            onValueChange={value => onChange(value as BreakdownField)}
          >
            <SelectTrigger aria-label={t(labels.breakdown)}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              {GROUPS.map(({ key, fields }) => (
                <SelectGroup key={key}>
                  <SelectLabel>{groupLabels[key]}</SelectLabel>
                  {fields.map(name => (
                    <SelectItem key={name} value={name}>
                      {fieldLabels[name]}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </Row>
        {children}
      </Column>
    );
  }

  return (
    <Grid columns="180px minmax(0, 1fr)" gap="6">
      <List
        aria-label={t(labels.breakdown)}
        // Without the list's own padding, the nav's top lines up with the table's.
        className="p-0"
        style={{ alignSelf: 'start' }}
        selectionMode="single"
        // Selected like a nav link, with a filled row rather than a checkmark.
        showCheckmark={false}
        value={[field]}
        // Picking the selected field again would clear the selection, so it is ignored.
        onValueChange={([value]) => value && onChange(value as BreakdownField)}
      >
        {GROUPS.map(({ key, fields }) => (
          <ListSection key={key} title={groupLabels[key]}>
            {fields.map(name => (
              <ListItem
                key={name}
                value={name}
                className="data-selected:bg-accent data-selected:font-medium data-selected:text-accent-foreground"
              >
                {fieldLabels[name]}
              </ListItem>
            ))}
          </ListSection>
        ))}
      </List>
      <Column minWidth="0">{children}</Column>
    </Grid>
  );
}

/** One value of a breakdown field, with its icon where there is one. */
export function BreakdownValue({ field, value }: { field: BreakdownField; value: string }) {
  const { t, labels } = useMessages();
  const { formatValue } = useFormat();

  if (!value) {
    // No referrer means the visitor came directly; no UTM tag means the visit was not tagged.
    const empty =
      field === 'referrer'
        ? t(labels.direct)
        : field.startsWith('utm')
          ? t(labels.none)
          : t(labels.unknown);

    return (
      <Text color="muted" truncate>
        {empty}
      </Text>
    );
  }

  const text = (
    <Text truncate title={value}>
      {formatValue(value, field)}
    </Text>
  );

  if ((ICON_TYPES as readonly string[]).includes(field)) {
    return (
      <TypeIcon type={field as (typeof ICON_TYPES)[number]} value={value}>
        {text}
      </TypeIcon>
    );
  }

  if (field === 'referrer') {
    return (
      <Row alignItems="center" gap="3" minWidth="0">
        <Favicon domain={value} />
        {text}
      </Row>
    );
  }

  return text;
}
