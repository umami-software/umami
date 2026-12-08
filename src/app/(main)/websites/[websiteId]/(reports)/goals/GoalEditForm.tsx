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
  TextField,
} from '@umami/react-zen';
import { useGoalDefinitionQuery, useMessages, useMobile, useUpdateQuery } from '@/components/hooks';
import { ActionToggle } from '@/components/input/ActionToggle';
import { LookupField } from '@/components/input/LookupField';

export function GoalEditForm({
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
  const { data } = useGoalDefinitionQuery(websiteId, id);
  const { mutateAsync, error, isPending, touch } = useUpdateQuery(
    `/websites/${websiteId}/goals${id ? `/${id}` : ''}`,
  );

  const handleSubmit = async (formData: Record<string, any>) => {
    await mutateAsync(
      { name: formData.name, description: formData.description, parameters: formData.parameters },
      {
        onSuccess: async () => {
          touch('websites:goals');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  if (id && !data) {
    return <GoalEditFormSkeleton isMobile={isMobile} />;
  }

  const defaultValues = {
    name: '',
    parameters: { type: 'path', value: '' },
  };

  return (
    <Form onSubmit={handleSubmit} error={error?.message} defaultValues={data || defaultValues}>
      {({ watch }) => {
        const type = watch('parameters.type');

        return (
          <>
            <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
              <TextField autoFocus />
            </FormField>
            <Column gap="2">
              <Label>{t(labels.action)}</Label>
              {isMobile ? (
                <Column gap style={{ minWidth: 0 }}>
                  <FormField name="parameters.type" rules={{ required: t(labels.required) }}>
                    <ActionToggle />
                  </FormField>
                  <FormField name="parameters.value" rules={{ required: t(labels.required) }}>
                    {({ field }) => {
                      return (
                        <LookupField
                          websiteId={websiteId}
                          type={type}
                          allowCustomValue
                          {...field}
                        />
                      );
                    }}
                  </FormField>
                </Column>
              ) : (
                <Grid columns="auto 1fr" gap>
                  <Column style={{ minWidth: 0 }}>
                    <FormField name="parameters.type" rules={{ required: t(labels.required) }}>
                      <ActionToggle />
                    </FormField>
                  </Column>
                  <Column style={{ minWidth: 0 }}>
                    <FormField name="parameters.value" rules={{ required: t(labels.required) }}>
                      {({ field }) => {
                        return (
                          <LookupField
                            websiteId={websiteId}
                            type={type}
                            allowCustomValue
                            {...field}
                          />
                        );
                      }}
                    </FormField>
                  </Column>
                </Grid>
              )}
            </Column>

            <DialogFooter>
              <Button variant="outline" onClick={onClose} disabled={isPending}>
                {t(labels.cancel)}
              </Button>
              <FormSubmitButton>{t(labels.save)}</FormSubmitButton>
            </DialogFooter>
          </>
        );
      }}
    </Form>
  );
}

function GoalEditFormSkeleton({ isMobile }: { isMobile?: boolean }) {
  const label = <Skeleton style={{ width: 72, height: 14 }} />;
  const input = <Skeleton style={{ width: '100%', height: 36 }} />;
  // About the width of the action toggle, which sizes to its labels.
  const action = <Skeleton style={{ width: 270, height: 36 }} />;

  return (
    <Column aria-busy="true" data-test="goal-edit-form-skeleton" gap="6">
      <Column gap="2">
        {label}
        {input}
      </Column>
      <Column gap="2">
        {label}
        {isMobile ? (
          <Column gap>
            {action}
            {input}
          </Column>
        ) : (
          <Grid columns="auto 1fr" gap>
            {action}
            {input}
          </Grid>
        )}
      </Column>
      <Row justifyContent="flex-end" gap="2">
        <Skeleton style={{ width: 80, height: 36 }} />
        <Skeleton style={{ width: 80, height: 36 }} />
      </Row>
    </Column>
  );
}
