import {
  Box,
  Button,
  Checkbox,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormFieldArray,
  FormSubmitButton,
  Grid,
  Icon,
  Row,
  Skeleton,
  Text,
  TextInput,
} from '@umami/react-zen';
import { useState } from 'react';
import {
  useApi,
  useFunnelDefinitionQuery,
  useMessages,
  useMobile,
  useUpdateQuery,
} from '@/components/hooks';
import { Plus, X } from '@/components/icons';
import { ActionToggle } from '@/components/input/ActionToggle';
import { LookupField } from '@/components/input/LookupField';
import { FUNNEL_FIELDS } from '@/lib/constants';
import type { FunnelStep, FunnelStepFilter } from '@/queries/sql';
import { EventDataFilterRow, getEventDataDateRange } from './EventDataFilterRow';

const FUNNEL_STEPS_MAX = 8;

/**
 * A step's number on the left rail, joined to the next step's number by a line.
 * The circle is offset 4px to sit centred against the 36px inputs beside it; for every step
 * after the first, that offset is filled with line so it meets the previous step's line.
 */
function StepRail({ index, isLast }: { index: number; isLast: boolean }) {
  return (
    <Column alignItems="center">
      <Box
        style={{ backgroundColor: index > 0 ? 'var(--border-default)' : undefined }}
        width="2px"
        height="4px"
        flexShrink="0"
      />
      <Row
        border
        backgroundColor="secondary"
        borderRadius="full"
        width="28px"
        height="28px"
        justifyContent="center"
        alignItems="center"
        flexShrink="0"
      >
        <Text weight="bold" size="sm">
          {index + 1}
        </Text>
      </Row>
      {!isLast && (
        <Box style={{ backgroundColor: 'var(--border-default)' }} width="2px" flexGrow="1" />
      )}
    </Column>
  );
}

function StepRailRow({
  index,
  isLast,
  children,
}: {
  index: number;
  isLast: boolean;
  children: React.ReactNode;
}) {
  return (
    <Grid columns="auto minmax(0, 1fr)" gapX="3">
      <StepRail index={index} isLast={isLast} />
      <Column paddingBottom={isLast ? undefined : '4'} minWidth="0">
        {children}
      </Column>
    </Grid>
  );
}

function StepRow({
  index,
  websiteId,
  initialEventName,
  onRemove,
}: {
  index: number;
  websiteId: string;
  initialEventName?: string;
  onRemove: () => void;
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { get, useQuery } = useApi();
  const [eventName, setEventName] = useState(initialEventName ?? '');
  const { startAt, endAt } = getEventDataDateRange();

  const { data: eventProperties } = useQuery<Array<{ propertyName: string }>>({
    queryKey: ['event-data:properties', { websiteId, eventName, searchValue: '', startAt, endAt }],
    queryFn: () =>
      get(`/websites/${websiteId}/event-data/properties`, {
        startAt,
        endAt,
        ...(eventName ? { event: eventName } : {}),
      }),
    enabled: !!websiteId && !!eventName,
  });

  const hasEventData = (eventProperties?.length ?? 0) > 0;

  const valueField = (
    <FormField name={`steps.${index}.value`} rules={{ required: t(labels.required) }}>
      {({ field, context }) => {
        const type = context.watch(`steps.${index}.type`);
        return (
          <LookupField
            websiteId={websiteId}
            type={type}
            allowCustomValue
            {...field}
            onValueChange={(v: string) => {
              setEventName(v);
            }}
          />
        );
      }}
    </FormField>
  );

  return (
    <Column gap>
      {isMobile ? (
        <Grid columns="1fr auto" gap alignItems="start">
          <Column gap>
            <FormField name={`steps.${index}.type`} rules={{ required: t(labels.required) }}>
              <ActionToggle />
            </FormField>
            {valueField}
          </Column>
          <Button variant="outline" onClick={onRemove}>
            <Icon size="sm">
              <X />
            </Icon>
          </Button>
        </Grid>
      ) : (
        <Grid columns="auto 1fr auto" gap>
          <Column>
            <FormField name={`steps.${index}.type`} rules={{ required: t(labels.required) }}>
              <ActionToggle />
            </FormField>
          </Column>
          <Column>{valueField}</Column>
          <Button variant="outline" onClick={onRemove}>
            <Icon size="sm">
              <X />
            </Icon>
          </Button>
        </Grid>
      )}
      <FormFieldArray name={`steps.${index}.filters`}>
        {({ fields: filterFields, append: appendFilter, remove: removeFilter, watch }) => {
          const stepType = watch(`steps.${index}.type`);

          return (
            <Grid gap>
              {filterFields.map(
                (
                  {
                    id: filterId,
                    property: initialProperty,
                    source,
                  }: { id: string } & Partial<FunnelStepFilter>,
                  filterIndex: number,
                ) =>
                  stepType === 'path' && source !== 'field' ? null : (
                    <EventDataFilterRow
                      key={filterId}
                      isField={source === 'field'}
                      stepType={stepType}
                      stepIndex={index}
                      filterIndex={filterIndex}
                      websiteId={websiteId}
                      eventName={eventName}
                      initialProperty={initialProperty}
                      onRemove={() => removeFilter(filterIndex)}
                    />
                  ),
              )}
              <Row gap>
                <Button
                  variant="ghost"
                  onClick={() =>
                    appendFilter({ source: 'field', property: '', operator: 'eq', value: '' })
                  }
                >
                  <Icon size="sm">
                    <Plus />
                  </Icon>
                  <Text>{t(labels.filter)}</Text>
                </Button>
                {stepType === 'event' && hasEventData && (
                  <Button
                    variant="ghost"
                    onClick={() => appendFilter({ property: '', operator: 'eq', value: '' })}
                  >
                    <Icon size="sm">
                      <Plus />
                    </Icon>
                    <Text>{t(labels.property)}</Text>
                  </Button>
                )}
              </Row>
            </Grid>
          );
        }}
      </FormFieldArray>
    </Column>
  );
}

export function FunnelEditForm({
  id,
  websiteId,
  onSave,
  onClose,
}: {
  id?: string;
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels } = useMessages();
  const { isMobile } = useMobile();
  const { data, isLoading } = useFunnelDefinitionQuery(websiteId, id);
  const { mutateAsync, error, isPending, touch } = useUpdateQuery(
    `/websites/${websiteId}/funnels${id ? `/${id}` : ''}`,
  );

  const handleSubmit = async ({
    name,
    steps,
    ...parameters
  }: {
    name: string;
    steps: FunnelStep[];
    [key: string]: unknown;
  }) => {
    await mutateAsync(
      {
        name,
        description: data?.description,
        parameters: {
          ...parameters,
          steps: steps.map(step =>
            step.type === 'path'
              ? { ...step, filters: step.filters?.filter(filter => filter.source === 'field') }
              : step,
          ),
        },
      },
      {
        onSuccess: async () => {
          touch('websites:funnels');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (id && isLoading) {
    return <FunnelEditFormSkeleton isMobile={isMobile} />;
  }

  const defaultValues = {
    name: data?.name || '',
    window: data?.parameters?.window || 60,
    strict: data?.parameters?.strict ?? false,
    steps: (data?.parameters?.steps || [{ type: 'path', value: '' }]).map(step => ({
      ...step,
      filters: (step.filters || []).map(filter =>
        step.type === 'path' && FUNNEL_FIELDS.includes(filter.property)
          ? { ...filter, source: 'field' }
          : filter,
      ),
    })),
  };

  return (
    <Form onSubmit={handleSubmit} error={error?.message} defaultValues={defaultValues}>
      <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
        <TextInput autoFocus />
      </FormField>
      <FormField
        name="window"
        label={t(labels.window)}
        rules={{
          required: t(labels.required),
          pattern: {
            value: /^[1-9][0-9]*$/,
            message: t(labels.invalidValue) || 'Must be greater than 0',
          },
        }}
      >
        <TextInput />
      </FormField>
      <FormField name="strict" label={t(labels.strictOrder)} orientation="horizontal">
        <Checkbox />
      </FormField>
      <FormFieldArray
        name="steps"
        label={t(labels.steps)}
        rules={{
          validate: value => value.length > 1 || 'At least two steps are required',
        }}
      >
        {({ fields, append, remove }) => {
          return (
            <Column gap>
              <Column>
                {fields.map(
                  (
                    { id, value: initialEventName }: { id: string; value?: string },
                    index: number,
                  ) => (
                    <StepRailRow key={id} index={index} isLast={index === fields.length - 1}>
                      <StepRow
                        index={index}
                        websiteId={websiteId}
                        initialEventName={initialEventName}
                        onRemove={() => remove(index)}
                      />
                    </StepRailRow>
                  ),
                )}
              </Column>
              <Row>
                <Button
                  variant="outline"
                  onClick={() => append({ type: 'path', value: '', filters: [] })}
                  disabled={fields.length >= FUNNEL_STEPS_MAX}
                >
                  <Icon>
                    <Plus />
                  </Icon>
                  <Text>{t(labels.add)}</Text>
                </Button>
              </Row>
            </Column>
          );
        }}
      </FormFieldArray>
      <DialogFooter>
        <Button variant="outline" onClick={onClose} disabled={isPending}>
          {t(labels.cancel)}
        </Button>
        <FormSubmitButton>{t(labels.save)}</FormSubmitButton>
      </DialogFooter>
    </Form>
  );
}

function FunnelEditFormSkeleton({ isMobile, steps = 2 }: { isMobile?: boolean; steps?: number }) {
  const label = <Skeleton style={{ width: 72, height: 14 }} />;
  const input = <Skeleton style={{ width: '100%', height: 36 }} />;
  // About the width of the action toggle, which sizes to its labels.
  const action = <Skeleton style={{ width: 270, height: 36 }} />;
  const iconButton = <Skeleton style={{ width: 36, height: 36 }} />;

  return (
    <Column aria-busy="true" data-test="funnel-edit-form-skeleton" gap="6">
      <Column gap="2">
        {label}
        {input}
      </Column>
      <Column gap="2">
        {label}
        {input}
      </Column>
      <Column gap="2">
        {label}
        <Column gap>
          <Column>
            {Array.from({ length: steps }, (_, index) => (
              <StepRailRow key={index} index={index} isLast={index === steps - 1}>
                {isMobile ? (
                  <Grid columns="1fr auto" gap alignItems="start">
                    <Column gap>
                      {action}
                      {input}
                    </Column>
                    {iconButton}
                  </Grid>
                ) : (
                  <Grid columns="auto 1fr auto" gap>
                    {action}
                    {input}
                    {iconButton}
                  </Grid>
                )}
              </StepRailRow>
            ))}
          </Column>
          <Row>
            <Skeleton style={{ width: 80, height: 36 }} />
          </Row>
        </Column>
      </Column>
      <Row justifyContent="flex-end" gap="2">
        <Skeleton style={{ width: 80, height: 36 }} />
        <Skeleton style={{ width: 80, height: 36 }} />
      </Row>
    </Column>
  );
}
