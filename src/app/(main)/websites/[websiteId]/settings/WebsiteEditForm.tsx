import {
  Card,
  CardContent,
  CardFooter,
  Form,
  FormField,
  FormSubmitButton,
  TextField,
} from '@umami/react-zen';
import { useRef } from 'react';
import { useMessages, useUpdateQuery, useWebsite } from '@/components/hooks';
import { DOMAIN_REGEX } from '@/lib/constants';

export function WebsiteEditForm({ websiteId, onSave }: { websiteId: string; onSave?: () => void }) {
  const website = useWebsite();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutateAsync, error, touch, toast } = useUpdateQuery(`/websites/${websiteId}`);
  const resetRef = useRef<((values?: any) => void) | null>(null);

  const handleSubmit = async (data: any) => {
    const { shareId, ...updateData } = data;
    await mutateAsync(updateData, {
      onSuccess: async () => {
        resetRef.current?.(data);
        toast(t(messages.saved));
        touch('websites');
        touch(`website:${website.id}`);
        onSave?.();
      },
    });
  };

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} values={website}>
      {({ formState: { isDirty }, reset }) => {
        resetRef.current = reset;

        return (
          <Card>
            <CardContent className="gap-6">
              <FormField name="id" label={t(labels.websiteId)}>
                <TextField
                  data-test="text-field-websiteId"
                  value={website?.id}
                  readOnly
                  allowCopy
                />
              </FormField>
              <FormField
                label={t(labels.name)}
                data-test="input-name"
                name="name"
                rules={{ required: t(labels.required) }}
              >
                <TextField />
              </FormField>
              <FormField
                label={t(labels.domain)}
                data-test="input-domain"
                name="domain"
                rules={{
                  required: t(labels.required),
                  pattern: {
                    value: DOMAIN_REGEX,
                    message: t(messages.invalidDomain),
                  },
                }}
              >
                <TextField />
              </FormField>
            </CardContent>
            <CardFooter className="justify-end">
              <FormSubmitButton variant="outline" disabled={!isDirty} data-test="button-submit">
                {t(labels.save)}
              </FormSubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </Form>
  );
}
