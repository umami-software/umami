import {
  Button,
  Column,
  DialogFooter,
  Form,
  FormController,
  FormField,
  FormSubmitButton,
  Grid,
  Label,
  Row,
  Skeleton,
  TextField,
} from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { FieldFiltersSkeleton } from '@/components/common/LoadingSkeletons';
import { useMessages, useMobile, useUpdateQuery, useWebsiteCohortQuery } from '@/components/hooks';
import { ActionToggle } from '@/components/input/ActionToggle';
import { DateFilter } from '@/components/input/DateFilter';
import { FieldFilters } from '@/components/input/FieldFilters';
import { LookupField } from '@/components/input/LookupField';
import { useFilterFormLayout } from '@/components/input/useFilterFormLayout';

// The filters section takes the height left over on mobile, where the dialog is full screen.
const filtersStyle = { flex: 1, minHeight: 0 };

// The fields above the filters take about 440px of the dialog, which is at most 80dvh tall. The
// panel gets what is left, between 240px and 360px, so the dialog fits on screen without
// scrolling as a whole; the field list and the filters scroll inside it.
const panelHeight = 'clamp(240px, calc(80dvh - 440px), 360px)';

export function CohortEditForm({
  cohortId,
  websiteId,
  filters = [],
  onSave,
  onClose,
}: {
  cohortId?: string;
  websiteId: string;
  filters?: any[];
  showFilters?: boolean;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { data } = useWebsiteCohortQuery(websiteId, cohortId);
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { isMobile } = useMobile();
  const { formStyle, panelStyle } = useFilterFormLayout({ panelHeight });
  const [currentMatch, setCurrentMatch] = useState<string>('all');

  useEffect(() => {
    setCurrentMatch((data?.parameters as any)?.match || 'all');
  }, [data]);

  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/segments${cohortId ? `/${cohortId}` : ''}`,
    {
      type: 'cohort',
    },
  );

  const handleSubmit = async (formData: any) => {
    await mutateAsync(
      {
        ...formData,
        parameters: {
          ...formData.parameters,
          match: currentMatch !== 'all' ? currentMatch : undefined,
        },
      },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('cohorts');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (cohortId && !data) {
    return <CohortEditFormSkeleton />;
  }

  const defaultValues = {
    name: '',
    parameters: { filters, dateRange: '30day', action: { type: 'path', value: '' } },
  };

  // Laid out like the goal form above the filters, and like the filter dialog (FilterEditForm)
  // from the filters down: the same panel, sizes and scrolling.
  return (
    <Form
      error={getErrorMessage(error)}
      onSubmit={handleSubmit}
      defaultValues={data || defaultValues}
      style={formStyle}
    >
      {({ watch }) => {
        const type = watch('parameters.action.type');

        return (
          <>
            <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
              <TextField autoFocus />
            </FormField>
            <Column gap="2">
              <Label>{t(labels.action)}</Label>
              {/* The action toggle sizes to its labels and the value takes the rest of the row,
                  or sits below it on narrow screens. */}
              <Grid columns={isMobile ? '1fr' : 'auto 1fr'} gap>
                <Column style={{ minWidth: 0 }}>
                  <FormField name="parameters.action.type" rules={{ required: t(labels.required) }}>
                    <ActionToggle />
                  </FormField>
                </Column>
                <Column style={{ minWidth: 0 }}>
                  <FormField
                    name="parameters.action.value"
                    rules={{ required: t(labels.required) }}
                  >
                    {({ field }) => {
                      return <LookupField websiteId={websiteId} type={type} {...field} />;
                    }}
                  </FormField>
                </Column>
              </Grid>
            </Column>
            <Column width="260px" gap="2">
              <Label>{t(labels.dateRange)}</Label>
              <FormField name="parameters.dateRange" rules={{ required: t(labels.required) }}>
                {({ field }) => (
                  <DateFilter
                    placement="bottom start"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              </FormField>
            </Column>
            <Column gap="2" style={filtersStyle}>
              <Label>{t(labels.filters)}</Label>
              {/* Bound without a wrapper, so the field list and the filters scroll on their own. */}
              <div style={panelStyle}>
                <FormController name="parameters.filters">
                  {({ field }) => (
                    <FieldFilters
                      websiteId={websiteId}
                      exclude={['path', 'event']}
                      value={field.value}
                      onChange={field.onChange}
                      match={currentMatch}
                      onMatchChange={setCurrentMatch}
                    />
                  )}
                </FormController>
              </div>
            </Column>
            <DialogFooter>
              <Button variant="outline" disabled={isPending} onClick={onClose}>
                {t(labels.cancel)}
              </Button>
              <FormSubmitButton data-test="button-submit" disabled={isPending}>
                {t(labels.save)}
              </FormSubmitButton>
            </DialogFooter>
          </>
        );
      }}
    </Form>
  );
}

function CohortEditFormSkeleton() {
  const { formStyle, panelStyle } = useFilterFormLayout({ panelHeight });
  const label = <Skeleton style={{ width: 72, height: 14 }} />;
  const input = <Skeleton style={{ width: '100%', height: 36 }} />;
  const button = <Skeleton style={{ width: 80, height: 36 }} />;

  // The same sizes as the form, so nothing moves when it loads.
  return (
    <Column aria-busy="true" data-test="cohort-edit-form-skeleton" gap="6" style={formStyle}>
      <Column gap="2">
        {label}
        {input}
      </Column>
      <Column gap="2">
        {label}
        {/* About the width of the action toggle, which sizes to its labels. */}
        <Grid columns="270px 1fr" gap>
          {input}
          {input}
        </Grid>
      </Column>
      <Column width="260px" gap="2">
        {label}
        {input}
      </Column>
      <Column gap="2" style={filtersStyle}>
        {label}
        <div style={panelStyle}>
          <FieldFiltersSkeleton />
        </div>
      </Column>
      <Row justifyContent="flex-end" gap="2">
        {button}
        {button}
      </Row>
    </Column>
  );
}
