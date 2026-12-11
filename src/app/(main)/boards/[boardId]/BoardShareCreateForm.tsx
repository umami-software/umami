import {
  Button,
  Checkbox,
  Column,
  DialogFooter,
  Form,
  FormField,
  FormSubmitButton,
  Loading,
  TextField,
} from '@umami/react-zen';
import { useState } from 'react';
import { useApi, useBoardQuery, useMessages, useModified, useNavigation } from '@/components/hooks';
import { ThemeModeSelector } from '@/components/input/ThemeModeSelector';
import {
  BOARD_ENTITY_TYPES,
  getBoardEntity,
  getBoardEntityParamKey,
  getBoardEntityType,
} from '@/lib/boards';
import { BoardEntitySelect } from '../BoardEntitySelect';

export function BoardShareCreateForm({
  boardId,
  onSave,
  onCancel,
}: {
  boardId: string;
  onSave?: () => void;
  onCancel?: () => void;
}) {
  const { post } = useApi();
  const { touch } = useModified();
  const { t, labels, getErrorMessage } = useMessages();
  const { teamId } = useNavigation();
  const { data: board, isLoading } = useBoardQuery(boardId);
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<any>(null);

  const entityType = getBoardEntityType(board);
  const paramKey = getBoardEntityParamKey(entityType);
  const defaultEntityId = getBoardEntity(board).entityId ?? '';
  const entityLabel =
    entityType === BOARD_ENTITY_TYPES.pixel
      ? t(labels.pixel)
      : entityType === BOARD_ENTITY_TYPES.link
        ? t(labels.link)
        : t(labels.website);

  const handleSubmit = async (data: {
    name: string;
    entityId?: string;
    allowFilter?: boolean;
    theme?: string;
  }) => {
    setIsPending(true);
    setError(null);

    try {
      await post(`/boards/${boardId}/shares`, {
        name: data.name,
        parameters: {
          allowFilter: data.allowFilter ?? true,
          theme: data.theme === 'system' ? undefined : data.theme,
          ...(paramKey && data.entityId ? { [paramKey]: data.entityId } : {}),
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

  if (isLoading) {
    return <Loading placement="absolute" />;
  }

  return (
    <Form
      onSubmit={handleSubmit}
      error={getErrorMessage(error)}
      defaultValues={{
        name: '',
        entityId: defaultEntityId,
        allowFilter: true,
        theme: 'system',
      }}
    >
      {({ watch, setValue }) => (
        <Column gap="6">
          <FormField label={t(labels.name)} name="name" rules={{ required: t(labels.required) }}>
            <TextField autoComplete="off" autoFocus />
          </FormField>
          {entityType && (
            <FormField label={entityLabel} name="entityId" rules={{ required: t(labels.required) }}>
              {() => (
                <BoardEntitySelect
                  entityType={entityType}
                  entityId={watch('entityId')}
                  teamId={board?.teamId ?? teamId}
                  width="100%"
                  onChange={value => setValue('entityId', value, { shouldDirty: true })}
                />
              )}
            </FormField>
          )}
          <FormField name="allowFilter" label={t(labels.filters)} orientation="horizontal">
            <Checkbox />
          </FormField>
          <FormField label={t(labels.theme)} name="theme">
            <ThemeModeSelector
              value={watch('theme')}
              includeSystem
              onChange={value => setValue('theme', value, { shouldDirty: true })}
            />
          </FormField>
          <DialogFooter>
            {onCancel && (
              <Button variant="outline" disabled={isPending} onClick={onCancel}>
                {t(labels.cancel)}
              </Button>
            )}
            <FormSubmitButton
              disabled={isPending || !watch('name') || (!!entityType && !watch('entityId'))}
            >
              {t(labels.add)}
            </FormSubmitButton>
          </DialogFooter>
        </Column>
      )}
    </Form>
  );
}
