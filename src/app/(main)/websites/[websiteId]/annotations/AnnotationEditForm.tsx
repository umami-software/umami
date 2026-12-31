import {
  Button,
  Column,
  DatePicker,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Text,
  TextInput,
} from '@umami/react-zen';
import { startOfDay } from 'date-fns';
import { useMemo, useState } from 'react';
import { useLocale, useMessages, useTimezone, useUpdateQuery } from '@/components/hooks';

export interface Annotation {
  id: string;
  websiteId: string;
  date: string;
  allDay: boolean;
  note: string;
}

export function AnnotationEditForm({
  annotation,
  websiteId,
  onSave,
  onClose,
}: {
  annotation?: Annotation;
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { locale } = useLocale();
  const { toUtc, fromUtc } = useTimezone();

  const initialDate = useMemo(
    () => (annotation ? fromUtc(new Date(annotation.date)) : new Date()),
    [annotation],
  );
  const [date, setDate] = useState<Date>(startOfDay(initialDate));

  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/annotations${annotation ? `/${annotation.id}` : ''}`,
  );

  const handleSubmit = async ({ note }: { note: string }) => {
    await mutateAsync(
      {
        date: toUtc(startOfDay(date)).toISOString(),
        allDay: true,
        note,
      },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('annotations');
          onSave?.();
          onClose?.();
        },
      },
    );
  };

  return (
    <Form
      error={getErrorMessage(error)}
      onSubmit={handleSubmit}
      defaultValues={{ note: annotation?.note || '' }}
      style={{ flex: 1 }}
    >
      {({ watch }) => {
        const noteLength = (watch('note') || '').length;
        const isOverLimit = noteLength > 500;

        return (
          <>
            <Column gap>
              <DatePicker
                triggerProps={{ style: { width: '100%', maxWidth: 280 } }}
                label={t(labels.date)}
                value={date}
                locale={locale}
                onValueChange={value => {
                  if (value) {
                    setDate(value);
                  }
                }}
              />

              <Column gap="1">
                <FormField
                  name="note"
                  label={t(labels.note)}
                  rules={{
                    required: t(labels.required),
                    maxLength: { value: 500, message: t(messages.maxLength, { n: '500' }) },
                  }}
                >
                  <TextInput asTextArea autoFocus style={{ minHeight: 128 }} />
                </FormField>
                <Text
                  size="sm"
                  color="muted"
                  align="right"
                  style={isOverLimit ? { color: 'var(--text-danger)' } : undefined}
                >
                  {noteLength} / 500
                </Text>
              </Column>
            </Column>
            <DialogFooter style={{ marginTop: 'auto' }}>
              <Button variant="outline" disabled={isPending} onClick={onClose}>
                {t(labels.cancel)}
              </Button>
              <FormSubmitButton disabled={isPending}>{t(labels.save)}</FormSubmitButton>
            </DialogFooter>
          </>
        );
      }}
    </Form>
  );
}
