import {
  Button,
  Column,
  FormField,
  Grid,
  Icon,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  useDebounce,
} from '@umami/react-zen';
import { endOfDay, subMonths } from 'date-fns';
import { useState } from 'react';
import { ComboBox } from '@/components/common/ComboBox';
import { useApi, useFields, useMessages, useMobile } from '@/components/hooks';
import { X } from '@/components/icons';
import { LookupField } from '@/components/input/LookupField';

export function getEventDataDateRange() {
  return {
    startAt: +subMonths(endOfDay(new Date()), 6),
    endAt: +endOfDay(new Date()),
  };
}

function PropertySelect({
  websiteId,
  eventName,
  value,
  onValueChange,
  onPropertyChange,
}: {
  websiteId: string;
  eventName?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  onPropertyChange?: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const [search, setSearch] = useState(value ?? '');
  const searchValue = useDebounce(search, 300);
  const { startAt, endAt } = getEventDataDateRange();

  const { data, isLoading } = useQuery<
    Array<{ eventName: string; propertyName: string; total: number }>
  >({
    queryKey: ['event-data:properties', { websiteId, eventName, searchValue, startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/properties`, {
        startAt,
        endAt,
        ...(eventName ? { event: eventName } : {}),
        ...(searchValue ? { propertyName: searchValue } : {}),
      }),
    enabled: !!websiteId,
  });

  const properties: string[] = Array.from(new Set<string>(data?.map(d => d.propertyName) ?? []));

  return (
    <ComboBox
      aria-label="PropertySelect"
      items={properties}
      inputValue={value}
      onInputValueChange={v => {
        setSearch(v);
        onValueChange?.(v);
        onPropertyChange?.(v);
      }}
      isLoading={isLoading}
    />
  );
}

function ValueSelect({
  websiteId,
  eventName,
  propertyName,
  value,
  onValueChange,
}: {
  websiteId: string;
  eventName?: string;
  propertyName?: string;
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const { get, useQuery } = useApi();
  const { startAt, endAt } = getEventDataDateRange();

  const { data, isLoading } = useQuery<Array<{ value: string; total: number }>>({
    queryKey: ['event-data:values', { websiteId, eventName, propertyName, startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/values`, {
        startAt,
        endAt,
        event: eventName,
        propertyName,
      }),
    enabled: !!(websiteId && eventName && propertyName),
  });

  const values: string[] = data?.map(d => d.value) ?? [];

  return (
    <ComboBox
      aria-label="ValueSelect"
      items={values}
      inputValue={value}
      onInputValueChange={v => {
        onValueChange?.(v);
      }}
      isLoading={isLoading}
    />
  );
}

function OperatorSelect({
  value = 'eq',
  onValueChange,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
}) {
  const { t, labels } = useMessages();
  const items = [
    { value: 'eq', label: t(labels.is) },
    { value: 'neq', label: t(labels.isNot) },
    { value: 'c', label: t(labels.contains) },
    { value: 'dnc', label: t(labels.doesNotContain) },
  ];

  return (
    <Select items={items} value={value} onValueChange={v => onValueChange?.(v as string)}>
      <SelectTrigger className="w-full">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {items.map(item => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

export interface EventDataFilterRowProps {
  isField: boolean;
  stepIndex: number;
  filterIndex: number;
  websiteId: string;
  eventName: string;
  initialProperty?: string;
  onRemove: () => void;
}

export function EventDataFilterRow({
  isField,
  stepIndex,
  filterIndex,
  websiteId,
  eventName,
  initialProperty,
  onRemove,
}: EventDataFilterRowProps) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const [propertyName, setPropertyName] = useState(initialProperty ?? '');
  const { fields } = useFields();
  const items = fields.map(({ name, filterLabel }) => ({ value: name, label: filterLabel }));
  const prefix = `steps.${stepIndex}.filters.${filterIndex}`;
  const propertyInput = (
    <FormField name={`${prefix}.property`} rules={{ required: t(labels.required) }}>
      {isField ? (
        ({ field, context }) => (
          <Select
            items={items}
            value={field.value}
            onValueChange={value => {
              field.onChange(value);
              setPropertyName(String(value));
              context.setValue(`${prefix}.value`, '');
            }}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>
              <SelectGroup>
                {items.map(item => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        )
      ) : (
        <PropertySelect
          websiteId={websiteId}
          eventName={eventName}
          onPropertyChange={setPropertyName}
        />
      )}
    </FormField>
  );
  const valueInput = (
    <FormField name={`${prefix}.value`}>
      {isField ? (
        ({ field }) => (
          <LookupField
            key={propertyName}
            websiteId={websiteId}
            type={propertyName}
            allowCustomValue
            {...field}
          />
        )
      ) : (
        <ValueSelect websiteId={websiteId} eventName={eventName} propertyName={propertyName} />
      )}
    </FormField>
  );

  if (isMobile) {
    return (
      <Grid columns="1fr auto" gap alignItems="start">
        <Column gap>
          {propertyInput}
          <FormField name={`steps.${stepIndex}.filters.${filterIndex}.operator`}>
            <OperatorSelect />
          </FormField>
          {valueInput}
        </Column>
        <Button variant="outline" onClick={onRemove}>
          <Icon size="sm">
            <X />
          </Icon>
        </Button>
      </Grid>
    );
  }

  return (
    <Grid columns="1fr auto 1fr auto" gap>
      <Column style={{ minWidth: 0 }}>{propertyInput}</Column>
      <Column style={{ minWidth: 0 }}>
        <FormField name={`steps.${stepIndex}.filters.${filterIndex}.operator`}>
          <OperatorSelect />
        </FormField>
      </Column>
      <Column style={{ minWidth: 0, overflow: 'hidden' }}>{valueInput}</Column>
      <Button variant="outline" onClick={onRemove}>
        <Icon size="sm">
          <X />
        </Icon>
      </Button>
    </Grid>
  );
}
