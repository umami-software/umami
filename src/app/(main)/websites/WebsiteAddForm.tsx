import {
  Button,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  TextInput,
} from '@umami/react-zen';
import { useMessages, useUpdateQuery } from '@/components/hooks';
import { DOMAIN_REGEX } from '@/lib/constants';
import { normalizeDomain } from '@/lib/format';

export function WebsiteAddForm({
  teamId,
  onSave,
  onClose,
  closeOnSave = true,
}: {
  teamId?: string;
  onSave?: (website: any) => void | Promise<void>;
  onClose?: () => void;
  closeOnSave?: boolean;
}) {
  const { t, labels, messages } = useMessages();
  const { mutateAsync, error, isPending } = useUpdateQuery('/websites', { teamId });

  const handleSubmit = async (data: any) => {
    const website = await mutateAsync(data);

    await onSave?.(website);

    if (closeOnSave) {
      onClose?.();
    }
  };

  return (
    <Form onSubmit={handleSubmit} error={error?.message}>
      <FormField
        label={t(labels.name)}
        data-test="input-name"
        name="name"
        rules={{ required: t(labels.required) }}
      >
        <TextInput autoComplete="off" />
      </FormField>

      <FormField
        label={t(labels.domain)}
        data-test="input-domain"
        name="domain"
        rules={{
          required: t(labels.required),
          validate: (value: string) =>
            DOMAIN_REGEX.test(normalizeDomain(value)) || t(messages.invalidDomain),
        }}
      >
        <TextInput autoComplete="off" />
      </FormField>
      <DialogFooter>
        {onClose && (
          <Button variant="outline" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
        )}
        <FormSubmitButton data-test="button-submit" disabled={false}>
          {t(labels.save)}
        </FormSubmitButton>
      </DialogFooter>
    </Form>
  );
}
