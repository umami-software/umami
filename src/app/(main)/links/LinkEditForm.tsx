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
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
  TextField,
} from '@umami/react-zen';
import { useRef, useState } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useConfig, useLinkQuery, useMessages, useSlug } from '@/components/hooks';
import { useUpdateQuery } from '@/components/hooks/queries/useUpdateQuery';
import { RefreshCw } from '@/components/icons';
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
  const { getHostUrl, hostUrls } = useSlug('link');
  const hasBaseUrls = hostUrls.length > 1;
  const { data, isLoading } = useLinkQuery(linkId);
  const [defaultSlug] = useState(generateId());
  const resetRef = useRef<((values?: any) => void) | null>(null);
  const isDialog = Boolean(onClose);

  const handleSubmit = async (formData: any) => {
    const { baseUrl, ...values } = formData;
    // Only send a base url the user changed, so a link left on the default keeps following it.
    const changed = baseUrl !== getHostUrl(data?.baseUrl);

    await mutateAsync(changed ? formData : values, {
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
    // Every base url reaches the same slug, so a link to any of them would redirect to itself.
    if (
      !isValidLinkUrl(url, cloudMode) ||
      hostUrls.some(hostUrl => url === `${hostUrl}/${formValues.slug}`)
    ) {
      return t(labels.invalidUrl);
    }
    return true;
  };

  if (linkId && isLoading) {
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
      defaultValues={linkId ? undefined : { slug: defaultSlug, baseUrl: getHostUrl() }}
      values={linkId && data ? { ...data, baseUrl: getHostUrl(data.baseUrl) } : undefined}
    >
      {({ formState: { isDirty }, reset, setValue, watch }) => {
        resetRef.current = reset;
        const slug = watch('slug') || defaultSlug;
        const baseUrl = watch('baseUrl');

        const fields = (
          <>
            <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
              <TextField autoComplete="off" autoFocus={isDialog} />
            </FormField>

            <FormField
              label={t(labels.destinationUrl)}
              name="url"
              rules={{ required: t(labels.required), validate: checkUrl }}
            >
              <TextField placeholder="https://example.com" autoComplete="off" />
            </FormField>

            {hasBaseUrls && (
              <FormField label={t(labels.domain)} name="baseUrl">
                <Select items={hostUrls.map(value => ({ value, label: value }))}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent alignItemWithTrigger={false}>
                    <SelectGroup>
                      {hostUrls.map(hostUrl => (
                        <SelectItem key={hostUrl} value={hostUrl}>
                          {hostUrl}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </FormField>
            )}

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
                  <TextField autoComplete="off" />
                </FormField>
                <Button
                  variant="outline"
                  onClick={() => setValue('slug', generateId(), { shouldDirty: true })}
                >
                  <IconLabel icon={<RefreshCw />} label={t(labels.regenerate)} />
                </Button>
              </Grid>
            )}

            <TextField
              label={t(labels.link)}
              value={`${getHostUrl(baseUrl)}/${slug}`}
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
