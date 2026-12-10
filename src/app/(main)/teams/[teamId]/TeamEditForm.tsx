import {
  Button,
  Card,
  CardContent,
  CardFooter,
  Form,
  FormField,
  FormSubmitButton,
  Row,
  TextField,
} from '@umami/react-zen';
import { useRef } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useMessages, useTeam, useUpdateQuery } from '@/components/hooks';
import { RefreshCw } from '@/components/icons';
import { getRandomChars } from '@/lib/generate';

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
  const { mutateAsync, error, isPending, touch, toast } = useUpdateQuery(`/teams/${teamId}`);
  const resetRef = useRef<((values?: any) => void) | null>(null);

  const handleSubmit = async (data: any) => {
    await mutateAsync(data, {
      onSuccess: async () => {
        resetRef.current?.(data);
        toast(t(messages.saved));
        touch('teams');
        touch(`teams:${teamId}`);
        onSave?.();
      },
    });
  };

  return (
    <Form onSubmit={handleSubmit} error={getErrorMessage(error)} values={team}>
      {({ formState: { isDirty }, reset, setValue }) => {
        resetRef.current = reset;

        return (
          <Card>
            <CardContent className="gap-6">
              <FormField name="id" label={t(labels.teamId)}>
                <TextField readOnly allowCopy />
              </FormField>
              <FormField
                name="name"
                label={t(labels.name)}
                rules={{ required: t(labels.required) }}
              >
                <TextField readOnly={!allowEdit} />
              </FormField>
              {showAccessCode && (
                <Row alignItems="flex-end" gap>
                  <FormField name="accessCode" label={t(labels.accessCode)} style={{ flex: 1 }}>
                    <TextField readOnly allowCopy />
                  </FormField>
                  {allowEdit && (
                    <Button
                      variant="outline"
                      onClick={() => setValue('accessCode', generateId(), { shouldDirty: true })}
                    >
                      <IconLabel icon={<RefreshCw />} label={t(labels.regenerate)} />
                    </Button>
                  )}
                </Row>
              )}
            </CardContent>
            {allowEdit && (
              <CardFooter className="justify-end">
                <FormSubmitButton variant="outline" disabled={!isDirty} loading={isPending}>
                  {t(labels.save)}
                </FormSubmitButton>
              </CardFooter>
            )}
          </Card>
        );
      }}
    </Form>
  );
}
