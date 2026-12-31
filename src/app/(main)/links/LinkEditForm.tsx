import {
  Button,
  Card,
  CardContent,
  CardFooter,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Grid,
  Loading,
  TextInput,
} from '@umami/react-zen';
import { useRef, useState } from 'react';
import cardStyles from '@/components/common/FormCard.module.css';
import { IconLabel } from '@/components/common/IconLabel';
import { useConfig, useLinkQuery, useMessages } from '@/components/hooks';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { RefreshCw } from '@/components/icons';
import { LINKS_URL } from '@/lib/constants';
import { getRandomChars } from '@/lib/generate';
import { isValidLinkUrl } from '@/lib/url';

const generateId = () => getRandomChars(9);

export function LinkEditForm({
  linkId,
  teamId,
  onSave,
  onClose,
}: {
  linkId?: string;
  teamId?: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(
    linkId ? `/links/${linkId}` : '/links',
    {
      id: linkId,
      teamId,
    },
  );
  const config = useConfig();
  const cloudMode = config?.cloudMode;
  const linksUrl = config?.linksUrl;
  const hostUrl = linksUrl || LINKS_URL;
  const { data, isLoading } = useLinkQuery(linkId);
  const [defaultSlug] = useState(generateId());
  const resetRef = useRef<((values?: any) => void) | null>(null);
  const isDialog = Boolean(onClose);

  const handleSubmit = async (formData: any) => {
    await mutateAsync(formData, {
      onSuccess: async () => {
        resetRef.current?.(formData);
        toast(t(messages.saved));
        touch('links');
        touch(`link:${linkId}`);
        onSave?.();
        onClose?.();
      },
    });
  };

  const checkUrl = (url: string, formValues: any) => {
    if (!isValidLinkUrl(url, cloudMode) || url === `${hostUrl}/${formValues.slug}`) {
      return t(labels.invalidUrl);
    }
    return true;
  };

  if (linkId && isLoading) {
    return isDialog ? (
      <Loading placement="absolute" />
    ) : (
      <Card className={cardStyles.card}>
        <Loading placement="absolute" />
      </Card>
    );
  }

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={linkId ? undefined : { slug: defaultSlug }}
      values={linkId && data ? data : undefined}
    >
      {({ formState: { isDirty }, reset, setValue, watch }) => {
        resetRef.current = reset;
        const slug = watch('slug') || defaultSlug;

        const fields = (
          <>
            <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
              <TextInput autoComplete="off" autoFocus={isDialog} />
            </FormField>

            <FormField
              label={t(labels.destinationUrl)}
              name="url"
              rules={{ required: t(labels.required), validate: checkUrl }}
            >
              <TextInput placeholder="https://example.com" autoComplete="off" />
            </FormField>

            {cloudMode ? (
              <FormField
                name="slug"
                rules={{
                  required: t(labels.required),
                }}
                style={{ display: 'none' }}
              >
                <input type="hidden" />
              </FormField>
            ) : (
              <Grid columns="1fr auto" alignItems="end" gap>
                <FormField
                  name="slug"
                  label={t(labels.slug)}
                  rules={{
                    required: t(labels.required),
                  }}
                >
                  <TextInput autoComplete="off" />
                </FormField>
                <Button
                  variant="outline"
                  onClick={() => setValue('slug', generateId(), { shouldDirty: true })}
                >
                  <IconLabel icon={<RefreshCw />} label={t(labels.regenerate)} />
                </Button>
              </Grid>
            )}

            <TextInput
              label={t(labels.link)}
              value={`${hostUrl}/${slug}`}
              autoComplete="off"
              readOnly
              allowCopy
            />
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
            <CardContent className={cardStyles.content}>{fields}</CardContent>
            <CardFooter className={cardStyles.actions}>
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
