import {
  Button,
  Form,
  FormButtons,
  FormField,
  FormSubmitButton,
  Row,
  TextField,
} from '@umami/react-zen';
import { Fragment } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useMessages, useTeam, useUpdateQuery } from '@/components/hooks';
import { RefreshCw } from '@/components/icons';
import { getRandomChars } from '@/lib/generate';
import { isValidPublicUrl, isValidTrackingUrl, PUBLIC_URL_MAX_LENGTH } from '@/lib/public-url';
import { PublicForwardingGuide } from './PublicForwardingGuide';

const generateId = () => `team_${getRandomChars(16)}`;

export function TeamEditForm({
  teamId,
  allowEdit,
  showAccessCode,
  onSave,
}: {
  teamId: string;
  allowEdit?: boolean;
  showAccessCode?: boolean;
  onSave?: () => void;
}) {
  const team = useTeam();
  const { t, labels, messages, getErrorMessage } = useMessages();
  const basePath = process.env.basePath || '';

  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(`/teams/${teamId}`);

  const handleSubmit = async (data: any) => {
    await mutateAsync(data, {
      onSuccess: async () => {
        toast(t(messages.saved));
        touch('teams');
        touch(`teams:${teamId}`);
        onSave?.();
      },
    });
  };

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={{
        ...team,
        publicUrl: team.publicUrl ?? '',
        linksUrl: team.linksUrl ?? '',
        pixelsUrl: team.pixelsUrl ?? '',
      }}
    >
      {({ setValue, watch }) => {
        return (
          <>
            <FormField name="id" label={t(labels.teamId)}>
              <TextField isReadOnly allowCopy />
            </FormField>
            <FormField name="name" label={t(labels.name)} rules={{ required: t(labels.required) }}>
              <TextField isReadOnly={!allowEdit} />
            </FormField>
            <FormField
              name="publicUrl"
              label={t(labels.publicUrl)}
              description={t(messages.teamPublicUrl, { path: basePath || '/' })}
              rules={{
                validate: (value: string) =>
                  isValidPublicUrl(value, basePath) ||
                  t(messages.invalidPublicUrl, { path: basePath || '/' }),
              }}
            >
              <TextField
                isReadOnly={!allowEdit}
                inputMode="url"
                maxLength={PUBLIC_URL_MAX_LENGTH}
                placeholder={`https://analytics.example.com${basePath}`}
              />
            </FormField>
            <PublicForwardingGuide publicUrl={watch('publicUrl') || ''} />
            {(
              [
                {
                  name: 'linksUrl',
                  type: 'link',
                  label: labels.linkUrl,
                  hint: messages.teamLinksUrl,
                  placeholder: 'https://example.com/q',
                },
                {
                  name: 'pixelsUrl',
                  type: 'pixel',
                  label: labels.pixelUrl,
                  hint: messages.teamPixelsUrl,
                  placeholder: 'https://pixel.example.com/p',
                },
              ] as const
            ).map(field => (
              <Fragment key={field.name}>
                <FormField
                  name={field.name}
                  label={t(field.label)}
                  description={t(field.hint)}
                  rules={{
                    validate: (value: string) =>
                      isValidTrackingUrl(value) || t(messages.invalidTrackingUrl),
                  }}
                >
                  <TextField
                    isReadOnly={!allowEdit}
                    inputMode="url"
                    maxLength={PUBLIC_URL_MAX_LENGTH}
                    placeholder={field.placeholder}
                  />
                </FormField>
                <PublicForwardingGuide publicUrl={watch(field.name) || ''} type={field.type} />
              </Fragment>
            ))}
            {showAccessCode && (
              <Row alignItems="flex-end" gap>
                <FormField name="accessCode" label={t(labels.accessCode)} style={{ flex: 1 }}>
                  <TextField isReadOnly allowCopy />
                </FormField>
                {allowEdit && (
                  <Button
                    onPress={() => setValue('accessCode', generateId(), { shouldDirty: true })}
                  >
                    <IconLabel icon={<RefreshCw />} label={t(labels.regenerate)} />
                  </Button>
                )}
              </Row>
            )}
            {allowEdit && (
              <FormButtons justifyContent="flex-end">
                <FormSubmitButton variant="primary" isLoading={isPending}>
                  {t(labels.save)}
                </FormSubmitButton>
              </FormButtons>
            )}
          </>
        );
      }}
    </Form>
  );
}
