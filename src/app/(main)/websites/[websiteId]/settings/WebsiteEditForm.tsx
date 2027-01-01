import {
  Card,
  CardContent,
  CardFooter,
  Form,
  FormField,
  FormSubmitButton,
  TextInput,
} from '@umami/react-zen';
import { useRef } from 'react';
import cardStyles from '@/components/common/FormCard.module.css';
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
            <CardContent className={cardStyles.content}>
              <FormField name="id" label={t(labels.websiteId)}>
                <TextInput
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
                <TextInput />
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
                <TextInput />
              </FormField>
            </CardContent>
            <CardFooter className={cardStyles.actions}>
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
