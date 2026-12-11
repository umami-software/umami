import {
  Button,
  Column,
  DialogFooter,
  Field,
  FieldLabel,
  Form,
  FormField,
  FormSubmitButton,
  Grid,
  Switch,
  TextField,
} from '@umami/react-zen';
import { useState } from 'react';
import { useApi, useMessages, useModified } from '@/components/hooks';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';

export function SimpleShareCreateForm({
  createPath,
  onSave,
  onCancel,
}: {
  createPath: string;
  onSave?: () => void;
  onCancel?: () => void;
}) {
  const { post } = useApi();
  const { touch } = useModified();
  const { t, labels, getErrorMessage } = useMessages();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);

  const handleSubmit = async (data: { name: string; allowFilter?: boolean; theme?: string }) => {
    setIsPending(true);
    setError(null);

    try {
      await post(createPath, {
        name: data.name,
        parameters: {
          allowFilter: data.allowFilter ?? true,
          theme: data.theme === 'system' ? undefined : data.theme,
        },
      });

      touch('shares');
      onSave?.();
    } catch (e) {
      setError(e);
    } finally {
      setIsPending(false);
    }
  };

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={{ name: '', allowFilter: true, theme: 'system' }}
    >
      {({ watch, setValue }) => (
        <Column gap="6">
          <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
            <TextField autoComplete="off" autoFocus />
          </FormField>
          <Grid columns={{ base: '1fr', sm: 'repeat(3, 1fr)' }} gap="3">
            <FormField label={t(labels.filters)} name="allowFilter">
              {({ controlProps }) => (
                <Field orientation="horizontal">
                  <Switch
                    {...controlProps}
                    checked={watch('allowFilter')}
                    onCheckedChange={value => setValue('allowFilter', value, { shouldDirty: true })}
                  />
                  <FieldLabel htmlFor={controlProps.id}>{t(labels.filtersEnabled)}</FieldLabel>
                </Field>
              )}
            </FormField>
            <FormField label={t(labels.theme)} name="theme" className="sm:col-span-2">
              <ThemeModeSelector
                value={watch('theme')}
                onChange={value => setValue('theme', value, { shouldDirty: true })}
              />
            </FormField>
          </Grid>
          <DialogFooter>
            {onCancel && (
              <Button variant="outline" disabled={isPending} onClick={onCancel}>
                {t(labels.cancel)}
              </Button>
            )}
            <FormSubmitButton disabled={isPending || !watch('name')}>
              {t(labels.add)}
            </FormSubmitButton>
          </DialogFooter>
        </Column>
      )}
    </Form>
  );
}
