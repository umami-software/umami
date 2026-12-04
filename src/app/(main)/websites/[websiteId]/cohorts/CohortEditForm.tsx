import {
  Button,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Grid,
  Label,
  Row,
  Skeleton,
  Text,
  TextField,
} from '@umami/react-zen';
import { useEffect, useState } from 'react';
import { FieldFiltersSkeleton } from '@/components/common/LoadingSkeletons';
import { useMessages, useUpdateQuery, useWebsiteCohortQuery } from '@/components/hooks';
import { ActionSelect } from '@/components/input/ActionSelect';
import { DateFilter } from '@/components/input/DateFilter';
import { FieldFilters } from '@/components/input/FieldFilters';
import { LookupField } from '@/components/input/LookupField';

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

  return (
    <Form
      error={getErrorMessage(error)}
      onSubmit={handleSubmit}
      defaultValues={data || defaultValues}
    >
      {({ watch }) => {
        const type = watch('parameters.action.type');

        return (
          <>
            <Column gap="4">
              <FormField
                name="name"
                label={t(labels.name)}
                rules={{ required: t(labels.required) }}
              >
                <TextField autoFocus />
              </FormField>

              <Column gap="2">
                <Label>{t(labels.action)}</Label>
                <Grid columns={{ base: '1fr', md: '1fr 1fr' }} gap>
                  <Column>
                    <FormField
                      name="parameters.action.type"
                      rules={{ required: t(labels.required) }}
                    >
                      <ActionSelect />
                    </FormField>
                  </Column>
                  <Column>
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

              <Column gap="2">
                <Text weight="bold">{t(labels.filters)}</Text>
                <FormField name="parameters.filters">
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
                </FormField>
              </Column>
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
  const label = <Skeleton style={{ width: 72, height: 14 }} />;
  const input = <Skeleton style={{ width: '100%', height: 36 }} />;
  const button = <Skeleton style={{ width: 80, height: 36 }} />;

  return (
    <Column aria-busy="true" data-test="cohort-edit-form-skeleton" gap="6">
      <Column gap="4">
        <Column gap="2">
          {label}
          {input}
        </Column>
        <Column gap="2">
          {label}
          <Grid columns={{ base: '1fr', md: '1fr 1fr' }} gap>
            {input}
            {input}
          </Grid>
        </Column>
        <Column width="260px" gap="2">
          {label}
          {input}
        </Column>
        <Column gap="2">
          <Skeleton style={{ width: 56, height: 16 }} />
          <FieldFiltersSkeleton />
        </Column>
      </Column>
      <Row justifyContent="flex-end" gap="2">
        {button}
        {button}
      </Row>
    </Column>
  );
}
