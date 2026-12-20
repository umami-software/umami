import {
  Button,
  Card,
  CardContent,
  CardFooter,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Label,
  Loading,
  Row,
  TextField,
} from '@umami/react-zen';
import { useRef, useState } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useConfig, useMessages, usePixelQuery } from '@/components/hooks';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { RefreshCw } from '@/components/icons';
import { PIXELS_URL } from '@/lib/constants';
import { getRandomChars } from '@/lib/generate';

const generateId = () => getRandomChars(9);

export function PixelEditForm({
  pixelId,
  teamId,
  onSave,
  onClose,
}: {
  pixelId?: string;
  teamId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    pixelId ? `/pixels/${pixelId}` : '/pixels',
    {
      id: pixelId,
      teamId,
    },
  );
  const config = useConfig();
  const pixelsUrl = config?.pixelsUrl;
  const hostUrl = pixelsUrl || PIXELS_URL;
  const { data, isLoading } = usePixelQuery(pixelId);
  const [defaultSlug] = useState(generateId());
  const resetRef = useRef<((values?: any) => void) | null>(null);
  const isDialog = Boolean(onClose);

  const handleSubmit = async (formData: any) => {
    await mutateAsync(formData, {
      onSuccess: async () => {
        resetRef.current?.(formData);
        toast(t(messages.saved));
        touch('pixels');
        touch(`pixel:${pixelId}`);
        onSave?.();
        onClose?.();
      },
    }).catch(err => {
      // The form already displays this validation error from the mutation.
      if (err?.code !== 'duplicate-slug') {
        throw err;
      }
    });
  };

  if (pixelId && isLoading) {
    return isDialog ? (
      <Loading placement="absolute" />
    ) : (
      <Card className="relative min-h-24">
        <Loading placement="absolute" />
      </Card>
    );
  }

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={pixelId ? undefined : { slug: defaultSlug }}
      values={pixelId && data ? data : undefined}
    >
      {({ formState: { isDirty }, reset, setValue, watch }) => {
        resetRef.current = reset;
        const slug = watch('slug') || defaultSlug;

        const fields = (
          <>
            <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
              <TextField autoComplete="off" />
            </FormField>

            <FormField
              name="slug"
              rules={{
                required: t(labels.required),
              }}
              style={{ display: 'none' }}
            >
              <input type="hidden" />
            </FormField>

            <Column gap="2">
              <Label>{t(labels.link)}</Label>
              <Row alignItems="center" gap>
                <TextField
                  value={`${hostUrl}/${slug}`}
                  autoComplete="off"
                  readOnly
                  allowCopy
                  style={{ width: '100%' }}
                />
                <Button
                  variant="outline"
                  onClick={() => setValue('slug', generateId(), { shouldDirty: true })}
                >
                  <IconLabel icon={<RefreshCw />} label={t(labels.regenerate)} />
                </Button>
              </Row>
            </Column>
          </>
        );

        if (isDialog) {
          return (
            <>
              {fields}
              <DialogFooter>
                <Button variant="outline" disabled={isPending} onClick={onClose}>
                  {t(labels.cancel)}
                </Button>
                <FormSubmitButton>{t(labels.save)}</FormSubmitButton>
              </DialogFooter>
            </>
          );
        }

        return (
          <Card>
            <CardContent className="gap-6">{fields}</CardContent>
            <CardFooter className="justify-end">
              <FormSubmitButton variant="outline" disabled={!isDirty}>
                {t(labels.save)}
              </FormSubmitButton>
            </CardFooter>
          </Card>
        );
      }}
    </Form>
  );
}
